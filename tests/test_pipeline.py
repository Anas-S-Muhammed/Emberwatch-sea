from pathlib import Path

import h3
import numpy as np
import pytest
import rasterio
from rasterio.transform import from_origin

from pipeline.ingest import assign_countries, normalize_csv
from pipeline.population import zonal_population

HEADER = "latitude,longitude,acq_date,acq_time,frp,confidence\n"
ROW = "-2.4,113.6,2026-09-15,42,19.3,n\n"


def test_viirs_normalization_and_deduplication():
    rows, rejected, duplicates = normalize_csv(HEADER + ROW + ROW, "NOAA-20")
    assert len(rows) == 1 and rejected == 0 and duplicates == 1
    assert rows[0].acquired_at.hour == 0 and rows[0].acquired_at.minute == 42
    assert rows[0].confidence == "nominal" and rows[0].mode == "live"
    other, _, _ = normalize_csv(HEADER + ROW, "NOAA-21")
    assert other[0].id != rows[0].id


@pytest.mark.parametrize("row", [
    "91,113,2026-09-15,1200,5,n\n", "-2,113,2026-09-15,2500,5,n\n",
    "-2,113,2026-09-15,1200,-1,n\n", "-2,113,2026-09-15,1200,nan,n\n",
    "-2,113,2026-09-15,1200,5,80\n", "nan,113,2026-09-15,1200,5,n\n",
])
def test_bad_records_are_rejected(row):
    rows, rejected, _ = normalize_csv(HEADER + row, "NOAA-20")
    assert not rows and rejected == 1


def test_api_error_text_cannot_be_ingested():
    with pytest.raises(ValueError, match="required columns"):
        normalize_csv("Invalid MAP_KEY", "NOAA-20")


def test_country_spatial_join():
    rows, _, _ = normalize_csv(HEADER + ROW, "NOAA-20")
    assigned = assign_countries(rows, Path(__file__).resolve().parents[1] / "data/countries.geojson")
    assert assigned[0].country == "Indonesia"


def test_raster_population_and_missing_coverage(tmp_path):
    cell = h3.latlng_to_cell(1.0, 103.0, 5)
    path = tmp_path / "count.tif"
    with rasterio.open(path, "w", driver="GTiff", height=400, width=400, count=1,
                       dtype="float32", crs="EPSG:4326", transform=from_origin(102, 2, .005, .005), nodata=-999) as ds:
        ds.write(np.ones((1, 400, 400), dtype="float32") * 2)
    result = zonal_population(path, [cell, h3.latlng_to_cell(30, 20, 5)], "test counts", 2020)
    assert result[cell].people > 0
    assert result[cell].coverage == 1
    assert len(result) == 1


def test_nodata_is_not_reported_as_known_zero(tmp_path):
    cell = h3.latlng_to_cell(1.0, 103.0, 5)
    path = tmp_path / "missing.tif"
    with rasterio.open(path, "w", driver="GTiff", height=100, width=100, count=1,
                       dtype="float32", crs="EPSG:4326", transform=from_origin(102, 2, .02, .02), nodata=-999) as ds:
        ds.write(np.full((1, 100, 100), -999, dtype="float32"))
    result = zonal_population(path, [cell], "test nodata", 2020)
    assert result[cell].coverage == 0
