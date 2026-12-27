"""Write the prebuilt snapshot from the saved FIRMS CSV. Run after changing the CSV or boundaries."""

import gzip
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / "backend"), str(ROOT)]

from emberwatch import snapshot  # noqa: E402

rows = [row.model_dump(mode="json") for row in snapshot.from_csv()]
snapshot.PREBUILT_PATH.write_bytes(gzip.compress(json.dumps(rows, separators=(",", ":")).encode(), mtime=0))
print(f"Wrote {len(rows)} observations to {snapshot.PREBUILT_PATH.relative_to(ROOT)}")
