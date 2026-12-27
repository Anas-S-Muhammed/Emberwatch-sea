"""Read-only API. Ingestion runs out of band; secrets never reach the browser."""

import csv
import io
import logging
import math
import os
from contextlib import asynccontextmanager
from datetime import date, datetime, time, timedelta, timezone
from typing import Literal

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse, Response

from . import demo, snapshot
from .analysis import explore
from .repository import MemoryRepository, PostgresRepository, TooManyRows

logger = logging.getLogger("emberwatch")
COUNTRIES = ["Indonesia", "Malaysia", "Thailand", "Myanmar", "Cambodia", "Laos", "Vietnam",
             "Philippines", "Singapore", "Brunei", "Timor-Leste", "Unassigned"]


@asynccontextmanager
async def lifespan(app: FastAPI):
    mode = os.getenv("DATA_MODE", "demo")
    if mode not in {"demo", "live", "snapshot"}:
        raise RuntimeError("DATA_MODE must be demo, live or snapshot")
    url = os.getenv("DATABASE_URL")
    if mode == "live" and not url:
        raise RuntimeError("Live mode requires DATABASE_URL; no synthetic fallback is allowed")
    if mode == "snapshot":
        rows = snapshot.observations()
        repo = MemoryRepository(rows)  # read from the saved CSV, no database needed
        app.state.first_day = min(row.acquired_at for row in rows).date()
    else:
        repo = PostgresRepository(url) if url else MemoryRepository()
        if url:
            repo.initialize(seed=mode == "demo")
    app.state.repo = repo
    app.state.mode = mode
    yield


app = FastAPI(title="EmberWatch API", version="1.0.0", lifespan=lifespan,
              description="Satellite thermal-anomaly exploration. Not an emergency warning system.")
app.add_middleware(GZipMiddleware, minimum_size=10_000)


@app.exception_handler(TooManyRows)
async def too_many_rows(request: Request, exc: TooManyRows):
    return JSONResponse(status_code=422, content={"detail": str(exc)})


@app.exception_handler(Exception)
async def internal_error(request: Request, exc: Exception):
    logger.error("Request failed: %s", type(exc).__name__)
    return JSONResponse(status_code=503, content={"detail": "Data service unavailable. Check backend health."})


@app.get("/health")
def health(request: Request):
    request.app.state.repo.healthy()
    return {"status": "ok", "mode": request.app.state.mode}


def stored_mode(mode):
    # Snapshot rows are real observations, so they are stored the same way as live ones.
    return "live" if mode == "snapshot" else mode


def anchor_for(mode, repo):
    if mode == "demo":
        return demo.ANCHOR
    if mode == "snapshot":
        return repo.latest("live")  # recency is measured from the newest saved detection
    return datetime.now(timezone.utc)


def notice_for(mode, repo, first_day=None):
    if mode == "demo":
        return "Synthetic scenario. Not current fire conditions."
    if mode == "snapshot":
        newest = repo.latest("live")
        return (f"Saved NASA FIRMS detections, {first_day:%d %b} to {newest:%d %b %Y}. "
                "Real observations, not current fire conditions.")
    return "NASA FIRMS detections. Ingestion is manual or externally scheduled; not continuous streaming."


@app.get("/v1/meta")
def metadata(request: Request):
    mode = request.app.state.mode
    repo = request.app.state.repo
    anchor = anchor_for(mode, repo)
    latest = repo.latest(stored_mode(mode))
    return {"mode": mode, "anchor": anchor.isoformat(), "latest_observation": latest,
            "countries": COUNTRIES, "h3_resolution": 5,
            "stale": latest is None or (anchor - latest).total_seconds() > 86400,
            "notice": notice_for(mode, repo, getattr(request.app.state, "first_day", None))}


def parse_bbox(value):
    if value is None:
        return None
    try:
        west, south, east, north = [float(v) for v in value.split(",")]
        if not all(math.isfinite(v) for v in [west, south, east, north]):
            raise ValueError
        if not (-180 <= west < east <= 180 and -90 <= south < north <= 90):
            raise ValueError
        return [west, south, east, north]
    except ValueError:
        raise HTTPException(422, "bbox must be west,south,east,north with valid increasing coordinates") from None


@app.get("/v1/explore")
def dashboard(
    request: Request, days: int = Query(7, ge=1, le=31),
    country: str | None = None,
    confidence: Literal["all", "low", "nominal", "high"] = "all",
    satellite: Literal["all", "NOAA-20", "NOAA-21", "S-NPP"] = "all",
    start_date: date | None = None, end_date: date | None = None,
    bbox: str | None = None, output: Literal["json", "csv"] = "json",
):
    if country and country not in COUNTRIES:
        raise HTTPException(422, "Unknown country")
    mode = request.app.state.mode
    repo = request.app.state.repo
    anchor = anchor_for(mode, repo)
    end = min(datetime.combine(end_date, time.max, timezone.utc), anchor) if end_date else anchor
    start = datetime.combine(start_date, time.min, timezone.utc) if start_date else (
        datetime.combine(end.date() - timedelta(days=days - 1), time.min, timezone.utc))
    if start > end or (end - start).total_seconds() > 31 * 86400:
        raise HTTPException(422, "Date range must be ordered, not in the future, and at most 31 days")
    rows = repo.query(stored_mode(mode), start, end, country, confidence, satellite, parse_bbox(bbox))
    populations = repo.population({row.h3 for row in rows}, stored_mode(mode))
    result = explore(rows, populations, start, end, anchor)
    if mode == "snapshot":
        # Days before the export begins were never observed here, so do not chart them as zero.
        first_day = request.app.state.first_day.isoformat()
        result["trend"] = [day for day in result["trend"] if day["date"] >= first_day]
    result["meta"] = {"mode": mode, "start": start.isoformat(), "end": end.isoformat(),
                      "anchor": anchor.isoformat(), "complete": True, "h3_resolution": 5}
    if output == "csv":
        stream = io.StringIO()
        fields = ["id", "country", "latitude", "longitude", "count", "max_frp", "activity", "priority",
                  "population", "population_source", "population_year", "population_coverage"]
        writer = csv.DictWriter(stream, fieldnames=["data_mode", *fields], extrasaction="ignore")
        writer.writeheader()
        for zone in result["zones"]:
            writer.writerow({"data_mode": mode, **zone})
        return Response(stream.getvalue(), media_type="text/csv", headers={
            "Content-Disposition": f'attachment; filename="emberwatch-{mode}-{end.date()}.csv"'})
    return result
