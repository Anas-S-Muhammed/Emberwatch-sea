"""Synthetic fixture, not satellite observations or measured population."""

import hashlib
import random
from datetime import datetime, timedelta, timezone

import h3

from .models import Observation, Population

ANCHOR = datetime(2026, 9, 15, 23, 59, 59, tzinfo=timezone.utc)
CENTRES = [
    ("Indonesia", -2.4, 113.6, 420),
    ("Indonesia", -1.7, 103.2, 290),
    ("Indonesia", 0.6, 101.5, 205),
    ("Malaysia", 2.2, 112.4, 135),
    ("Malaysia", 5.9, 100.6, 60),
    ("Thailand", 18.3, 99.3, 160),
    ("Myanmar", 20.1, 96.4, 115),
    ("Cambodia", 12.8, 105.0, 90),
    ("Laos", 18.2, 103.4, 85),
    ("Vietnam", 13.8, 108.2, 65),
    ("Philippines", 8.2, 125.5, 55),
]


def observations() -> list[Observation]:
    rng = random.Random(41)
    rows = []
    for country, lat, lon, count in CENTRES:
        for _ in range(count):
            latitude = round(rng.gauss(lat, 0.35), 5)
            longitude = round(rng.gauss(lon, 0.43), 5)
            age = rng.triangular(0, 168, 18)
            rows.append(Observation(
                id=f"demo-{len(rows):05d}", latitude=latitude, longitude=longitude,
                acquired_at=ANCHOR - timedelta(hours=age),
                frp=round(min(450, rng.lognormvariate(2.5, 1.05)), 1),
                confidence=rng.choices(["low", "nominal", "high"], [8, 57, 35])[0],
                satellite=rng.choice(["NOAA-20", "NOAA-21", "S-NPP"]),
                country=country, h3=h3.latlng_to_cell(latitude, longitude, 5), mode="demo",
            ))
    return rows


def populations(rows: list[Observation]) -> dict[str, Population]:
    return {
        cell: Population(
            people=350 + int(hashlib.sha256(cell.encode()).hexdigest()[:6], 16) % 19000,
            source="Synthetic fixture; not WorldPop", year=2026, coverage=1,
        ) for cell in {row.h3 for row in rows}
    }
