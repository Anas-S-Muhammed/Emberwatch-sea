"""Entry point for the hosted read-only API (Vercel). Serves the saved FIRMS snapshot by default."""

import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path[:0] = [str(ROOT / "backend")]
os.environ.setdefault("DATA_MODE", "snapshot")

from emberwatch.main import app  # noqa: E402,F401
