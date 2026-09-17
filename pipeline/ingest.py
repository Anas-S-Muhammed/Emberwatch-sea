"""python -m pipeline.ingest --days 3 [--csv path/to/firms.csv]."""

import argparse
import csv
import hashlib
import io
import json
import os
from datetime import datetime, timezone
from pathlib import Path

import geopandas as gpd
import h3
import httpx
import pandas as pd

from emberwatch.models import Observation
from emberwatch.repository import PostgresRepository, ROOT

SOURCES = {"VIIRS_NOAA20_NRT": "NOAA-20", "VIIRS_NOAA21_NRT": "NOAA-21", "VIIRS_SNPP_NRT": "S-NPP"}
CONFIDENCE = {"l": "low", "n": "nominal", "h": "high", "low": "low", "nominal": "nominal", "high": "high"}
REQUIRED = {"latitude", "longitude", "acq_date", "acq_time", "frp", "confidence"}
SEA = {"Indonesia", "Malaysia", "Thailand", "Myanmar", "Cambodia", "Laos", "Vietnam",
       "Philippines", "Singapore", "Brunei", "Timor-Leste"}


def normalize_csv(raw: str, satellite: str) -> tuple[list[Observation], int, int]:
    reader = csv.DictReader(io.StringIO(raw.strip()))
    if not REQUIRED.issubset(reader.fieldnames or []):
        raise ValueError("Response is not a supported VIIRS CSV; required columns are missing")
    rows, rejected, duplicates, seen = [], 0, 0, set()
    for record in reader:
        try:
            lat, lon = float(record["latitude"]), float(record["longitude"])
            if not (-90 <= lat <= 90 and -180 <= lon <= 180):
                raise ValueError("Invalid coordinate")
            hhmm = record["acq_time"].strip().zfill(4)
            acquired = datetime.strptime(f"{record['acq_date']} {hhmm}", "%Y-%m-%d %H%M").replace(tzinfo=timezone.utc)
            identity = f"{satellite}|{acquired.isoformat()}|{lat:.6f}|{lon:.6f}"
            row = Observation(
                id=hashlib.sha256(identity.encode()).hexdigest(), latitude=lat, longitude=lon,
                acquired_at=acquired, frp=float(record["frp"]),
                confidence=CONFIDENCE[record["confidence"].strip().lower()],
                satellite=satellite, country="Unassigned", h3=h3.latlng_to_cell(lat, lon, 5), mode="live",
            )
            if row.id in seen:
                duplicates += 1
                continue
            seen.add(row.id)
            rows.append(row)
        except (ValueError, KeyError, OverflowError):
            rejected += 1
    return rows, rejected, duplicates


def assign_countries(rows: list[Observation], boundaries: Path) -> list[Observation]:
    if not rows:
        return []
    countries = gpd.read_file(boundaries).to_crs(4326)
    name_column = "ADMIN" if "ADMIN" in countries else "name"
    countries = countries.rename(columns={name_column: "country_name"})
    countries["country_name"] = countries.country_name.replace({"East Timor": "Timor-Leste"})
    countries = countries[countries.country_name.isin(SEA)]
    points = gpd.GeoDataFrame(pd.DataFrame([r.model_dump() for r in rows]),
                              geometry=gpd.points_from_xy([r.longitude for r in rows],
                                                          [r.latitude for r in rows]), crs=4326)
    joined = gpd.sjoin(points, countries[["country_name", "geometry"]], how="left", predicate="within")
    # A coarse boundary can miss coastal/small-island points; retain them as Unassigned.
    joined = joined[~joined.index.duplicated(keep="first")]
    for index, value in joined.country_name.items():
        rows[index].country = value if pd.notna(value) else "Unassigned"
    return rows


def fetch_csv(key: str, source: str, days: int) -> str:
    if not key:
        raise ValueError("FIRMS_MAP_KEY is required for live ingestion")
    url = f"https://firms.modaps.eosdis.nasa.gov/api/area/csv/{key}/{source}/92,-11,142,29/{days}"
    try:
        with httpx.Client(timeout=60, transport=httpx.HTTPTransport(retries=2)) as client:
            response = client.get(url)
            response.raise_for_status()
            return response.text
    except httpx.HTTPError:
        # httpx exception strings may contain the key-bearing URL. Never log them.
        raise RuntimeError("FIRMS request failed. Check key, network, service status and quota.") from None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--days", type=int, choices=range(1, 6), default=3)
    parser.add_argument("--source", choices=list(SOURCES), default="VIIRS_NOAA20_NRT")
    parser.add_argument("--csv", type=Path)
    parser.add_argument("--boundaries", type=Path, default=ROOT / "data/countries.geojson")
    args = parser.parse_args()
    url = os.getenv("DATABASE_URL")
    if not url:
        parser.error("DATABASE_URL is required")
    raw = args.csv.read_text(encoding="utf-8-sig") if args.csv else fetch_csv(
        os.getenv("FIRMS_MAP_KEY", ""), args.source, args.days)
    rows, rejected, duplicates = normalize_csv(raw, SOURCES[args.source])
    rows = assign_countries(rows, args.boundaries)
    # Preserve exact inputs for reproducibility, without the credential-bearing request URL.
    digest = hashlib.sha256(raw.encode()).hexdigest()
    archive = ROOT / "data/raw"
    archive.mkdir(parents=True, exist_ok=True)
    (archive / f"{digest}.csv").write_text(raw)
    repo = PostgresRepository(url)
    repo.initialize()
    inserted = repo.upsert(rows)
    duplicates += len(rows) - inserted
    with repo.connect() as conn:
        conn.execute("INSERT INTO ingestion_runs(source,accepted,rejected,duplicate_count,raw_sha256) "
                     "VALUES (%s,%s,%s,%s,%s)", (args.source, inserted, rejected, duplicates, digest))
    print(json.dumps({"inserted": inserted, "rejected": rejected, "duplicates": duplicates,
                      "raw_sha256": digest, "source": args.source}))


if __name__ == "__main__":
    main()
