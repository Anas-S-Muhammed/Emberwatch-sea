"""Saved NASA FIRMS detections: real observations, but not current fire conditions."""

import gzip
import json

from .models import Observation
from .repository import ROOT

# NOAA-20 VIIRS near real-time export (South East Asia, 7 days), clipped to the pipeline bounding box.
CSV_PATH = ROOT / "data/snapshot/firms_noaa20_sea_2026-12-18_2026-12-25.csv"


# The CSV after validation and country assignment, written by scripts/build_snapshot.py.
# Hosted deployments read this so they do not need pandas or GeoPandas.
PREBUILT_PATH = ROOT / "data/snapshot/observations.json.gz"


def observations() -> list[Observation]:
    if PREBUILT_PATH.exists():
        records = json.loads(gzip.decompress(PREBUILT_PATH.read_bytes()))
        return [Observation(**record) for record in records]
    return from_csv()


def from_csv() -> list[Observation]:
    # Imported here so demo and live start-up do not load the geospatial stack.
    from pipeline.ingest import assign_countries, normalize_csv

    rows, _, _ = normalize_csv(CSV_PATH.read_text(encoding="utf-8"), "NOAA-20")
    return assign_countries(rows, ROOT / "data/countries.geojson")
