import csv
import io

import pytest
from fastapi.testclient import TestClient

from emberwatch import snapshot
from emberwatch.main import app


@pytest.fixture
def client(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setenv("DATA_MODE", "demo")
    with TestClient(app) as client:
        yield client


def test_health_and_demo_metadata(client):
    assert client.get("/health").json() == {"status": "ok", "mode": "demo"}
    meta = client.get("/v1/meta").json()
    assert "Synthetic" in meta["notice"]
    assert meta["h3_resolution"] == 5


def test_country_confidence_and_satellite_filters(client):
    result = client.get("/v1/explore?country=Indonesia&confidence=high&satellite=NOAA-20").json()
    assert result["summary"]["detections"] > 0
    assert all(r["country"] == "Indonesia" and r["confidence"] == "high" and r["satellite"] == "NOAA-20"
               for r in result["observations"])


@pytest.mark.parametrize("query", ["days=0", "days=99", "country=Atlantis", "confidence=99",
    "start_date=2026-09-15&end_date=2026-09-01", "bbox=bad", "bbox=nan,0,1,2",
    "bbox=100,0,90,10", "start_date=2027-01-01", "satellite=MODIS"])
def test_invalid_queries_return_422(client, query):
    assert client.get("/v1/explore?" + query).status_code == 422


def test_bbox_filters_points(client):
    result = client.get("/v1/explore?bbox=100,-5,110,5").json()
    assert result["observations"]
    assert all(100 <= r["longitude"] <= 110 and -5 <= r["latitude"] <= 5 for r in result["observations"])


def test_csv_respects_filters_and_labels_demo(client):
    response = client.get("/v1/explore?country=Malaysia&output=csv")
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/csv")
    rows = list(csv.DictReader(io.StringIO(response.text)))
    assert rows and all(r["country"] == "Malaysia" and r["data_mode"] == "demo" for r in rows)


def test_date_window_and_counts_reconcile(client):
    result = client.get("/v1/explore?start_date=2026-09-12&end_date=2026-09-13").json()
    assert len(result["trend"]) == 2
    assert result["summary"]["detections"] == sum(d["count"] for d in result["trend"])
    assert all("2026-09-12" <= r["acquired_at"][:10] <= "2026-09-13" for r in result["observations"])


def test_live_mode_cannot_fall_back_to_demo(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setenv("DATA_MODE", "live")
    with pytest.raises(RuntimeError, match="requires DATABASE_URL"):
        with TestClient(app):
            pass


def test_snapshot_mode_serves_saved_real_detections(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setenv("DATA_MODE", "snapshot")
    with TestClient(app) as client:
        meta = client.get("/v1/meta").json()
        assert meta["mode"] == "snapshot" and not meta["stale"]
        assert "not current" in meta["notice"]
        result = client.get("/v1/explore?days=31").json()
        saved = snapshot.CSV_PATH.read_text(encoding="utf-8").strip().splitlines()[1:]
        assert result["summary"]["detections"] == len(saved)
        assert result["summary"]["detections"] == sum(d["count"] for d in result["trend"])
        # No population raster is bundled, so nothing may be invented.
        assert result["summary"]["population_in_cells"] is None
        assert result["ranked_by"] == "activity"
        assert client.get("/v1/explore?country=Malaysia&days=31").json()["summary"]["detections"] > 0
