from emberwatch import snapshot
from fastapi.testclient import TestClient
from emberwatch.main import app


def test_prebuilt_snapshot_matches_the_saved_csv():
    assert snapshot.observations() == snapshot.from_csv()


def test_snapshot_trend_starts_at_first_saved_day(monkeypatch):
    monkeypatch.setenv("DATA_MODE", "snapshot")
    with TestClient(app) as client:
        body = client.get("/v1/explore?days=31").json()
    assert body["trend"][0]["date"] == min(r.acquired_at for r in snapshot.from_csv()).date().isoformat()
