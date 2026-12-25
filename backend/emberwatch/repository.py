"""PostGIS repository; explicit in-memory adapter for local demo and tests."""

from datetime import datetime
from pathlib import Path

import psycopg
from psycopg.rows import dict_row

from . import demo
from .models import Observation, Population

ROOT = Path(__file__).resolve().parents[2]
MAX_ROWS = 50000


class TooManyRows(ValueError):
    pass


class MemoryRepository:
    def __init__(self, rows: list[Observation] | None = None):
        # Without rows this is the synthetic demo. Supplied rows carry no population counts.
        self.rows = demo.observations() if rows is None else rows
        self.pop = demo.populations(self.rows) if rows is None else {}

    def query(self, mode, start, end, country, confidence, satellite, bbox=None):
        return [r for r in self.rows if r.mode == mode and start <= r.acquired_at <= end
                and (not country or r.country == country)
                and (confidence == "all" or r.confidence == confidence)
                and (satellite == "all" or r.satellite == satellite)
                and (bbox is None or (bbox[0] <= r.longitude <= bbox[2]
                                     and bbox[1] <= r.latitude <= bbox[3]))]

    def population(self, cells, mode):
        return {c: self.pop[c] for c in cells if c in self.pop and mode == "demo"}

    def latest(self, mode):
        return max((r.acquired_at for r in self.rows if r.mode == mode), default=None)

    def healthy(self):
        return True


class PostgresRepository:
    def __init__(self, url: str):
        self.url = url

    def connect(self):
        return psycopg.connect(self.url, row_factory=dict_row, connect_timeout=5,
                               options="-c statement_timeout=15000")

    def initialize(self, seed: bool = False):
        with self.connect() as conn:
            conn.execute((ROOT / "database/001_initial.sql").read_text())
        if seed:
            rows = demo.observations()
            self.upsert(rows)
            self.save_population(demo.populations(rows), "demo")

    def upsert(self, rows: list[Observation]) -> int:
        if not rows:
            return 0
        with self.connect() as conn:
            with conn.cursor() as cur:
                cur.executemany(
                    "INSERT INTO observations (id,latitude,longitude,acquired_at,frp,"
                    "confidence,satellite,country,h3,mode) VALUES "
                    "(%(id)s,%(latitude)s,%(longitude)s,%(acquired_at)s,%(frp)s,"
                    "%(confidence)s,%(satellite)s,%(country)s,%(h3)s,%(mode)s) "
                    "ON CONFLICT (id) DO NOTHING", [r.model_dump() for r in rows])
                return cur.rowcount

    def query(self, mode, start: datetime, end: datetime, country, confidence, satellite, bbox=None):
        clauses = ["mode = %s", "acquired_at >= %s", "acquired_at <= %s"]
        values = [mode, start, end]
        for field, value in [("country", country), ("confidence", confidence), ("satellite", satellite)]:
            if value and value != "all":
                clauses.append(f"{field} = %s")
                values.append(value)
        if bbox:
            clauses.append("ST_Intersects(geom, ST_MakeEnvelope(%s,%s,%s,%s,4326))")
            values.extend(bbox)
        sql = ("SELECT id,latitude,longitude,acquired_at,frp,confidence,satellite,country,h3,mode "
               "FROM observations WHERE " + " AND ".join(clauses)
               + " ORDER BY acquired_at DESC, id LIMIT %s")
        with self.connect() as conn:
            rows = conn.execute(sql, [*values, MAX_ROWS + 1]).fetchall()
        if len(rows) > MAX_ROWS:
            raise TooManyRows("More than 50,000 detections. Narrow the dates, country, or bounding box.")
        return [Observation(**row) for row in rows]

    def population(self, cells, mode):
        with self.connect() as conn:
            rows = conn.execute(
                "SELECT h3,people,source,year,coverage FROM population_cells "
                "WHERE mode = %s AND h3 = ANY(%s)", (mode, list(cells))).fetchall()
        return {r.pop("h3"): Population(**r) for r in rows}

    def save_population(self, cells, mode):
        with self.connect() as conn, conn.cursor() as cur:
            cur.executemany(
                "INSERT INTO population_cells(h3,mode,people,source,year,coverage) "
                "VALUES(%s,%s,%s,%s,%s,%s) ON CONFLICT(h3,mode) DO UPDATE SET "
                "people=excluded.people, source=excluded.source, year=excluded.year, coverage=excluded.coverage",
                [(h, mode, p.people, p.source, p.year, p.coverage) for h, p in cells.items()])

    def latest(self, mode):
        with self.connect() as conn:
            return conn.execute("SELECT max(acquired_at) AS latest FROM observations WHERE mode=%s",
                                (mode,)).fetchone()["latest"]

    def healthy(self):
        with self.connect() as conn:
            conn.execute("SELECT 1")
        return True
