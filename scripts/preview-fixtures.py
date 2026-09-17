"""Generate real API responses for UI-only review without Python in the browser host.

Not used by the Docker app. PYTHONPATH=backend:. python scripts/preview-fixtures.py
"""
import json
import os
from pathlib import Path

from fastapi.testclient import TestClient

from emberwatch.main import app

os.environ["DATA_MODE"] = "demo"
os.environ.pop("DATABASE_URL", None)
out = Path(__file__).resolve().parents[1] / "frontend/tests/fixtures"
out.mkdir(parents=True, exist_ok=True)
with TestClient(app) as client:
    (out / "meta.json").write_text(json.dumps(client.get("/v1/meta").json()))
    for name, query in {"all": "", "malaysia": "country=Malaysia", "singapore": "country=Singapore",
                        "high": "confidence=high", "three-days": "days=3"}.items():
        (out / f"{name}.json").write_text(json.dumps(client.get("/v1/explore?" + query).json()))
