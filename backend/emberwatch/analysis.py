"""Transparent heuristic scores, not validated hazard or loss predictions."""

import math
from collections import Counter, defaultdict
from datetime import datetime, timedelta

import h3

from .models import Observation, Population


def activity_score(count: int, max_frp: float, age_hours: float) -> float:
    count_term = min(count / 20, 1)
    frp_term = min(math.log1p(max_frp) / math.log1p(100), 1)
    recency_term = math.exp(-max(age_hours, 0) / 48)
    return round(100 * (0.45 * count_term + 0.35 * frp_term + 0.20 * recency_term), 1)


def priority_score(activity: float, population: Population | None) -> float | None:
    if population is None or population.coverage < 0.95:
        return None
    pop_term = min(math.log1p(population.people) / math.log1p(25000), 1)
    return round(0.70 * activity + 30 * pop_term, 1)


def explore(rows: list[Observation], populations: dict[str, Population],
            start: datetime, end: datetime, anchor: datetime) -> dict:
    groups = defaultdict(list)
    by_day = Counter()
    by_country = Counter()
    for row in rows:
        groups[row.h3].append(row)
        by_day[row.acquired_at.date().isoformat()] += 1
        by_country[row.country] += 1
    zones = []
    for cell, detections in groups.items():
        pop = populations.get(cell)
        newest = max(r.acquired_at for r in detections)
        max_frp = max(r.frp for r in detections)
        activity = activity_score(len(detections), max_frp, (anchor - newest).total_seconds() / 3600)
        score = priority_score(activity, pop)
        lat, lon = h3.cell_to_latlng(cell)
        ring = [[lng, lat] for lat, lng in h3.cell_to_boundary(cell)]
        ring.append(ring[0])
        zones.append({
            "id": cell, "country": Counter(r.country for r in detections).most_common(1)[0][0],
            "latitude": lat, "longitude": lon, "count": len(detections), "max_frp": max_frp,
            "mean_frp": round(sum(r.frp for r in detections) / len(detections), 2),
            "activity": activity, "priority": score,
            "population": round(pop.people) if pop and pop.coverage >= 0.95 else None,
            "population_source": pop.source if pop else None,
            "population_year": pop.year if pop else None,
            "population_coverage": pop.coverage if pop else None,
            "high_confidence": sum(r.confidence == "high" for r in detections),
            "latest": newest.isoformat(), "area_km2": round(h3.cell_area(cell, "km^2"), 2),
            "geometry": {"type": "Polygon", "coordinates": [ring]},
        })
    # Use one comparable metric across the entire ranking, never mix two scales.
    ranked_by = "priority" if zones and all(z["priority"] is not None for z in zones) else "activity"
    zones.sort(key=lambda z: (-z[ranked_by], z["id"]))
    series = []
    current = start.date()
    while current <= end.date():
        key = current.isoformat()
        series.append({"date": key, "count": by_day[key]})
        current += timedelta(days=1)
    valid_pop = [z for z in zones if z["population"] is not None]
    return {
        "summary": {"detections": len(rows), "zones": len(zones),
                    "high_confidence": sum(r.confidence == "high" for r in rows),
                    "max_frp": max((r.frp for r in rows), default=0),
                    "mean_frp": round(sum(r.frp for r in rows) / len(rows), 1) if rows else 0,
                    "population_in_cells": sum(z["population"] for z in valid_pop) if valid_pop else None,
                    "population_coverage_pct": round(100 * len(valid_pop) / len(zones), 1) if zones else 0,
                    "elevated_zones": sum(z[ranked_by] >= 65 for z in zones)},
        "ranked_by": ranked_by, "zones": zones, "trend": series,
        "countries": [{"country": c, "count": n} for c, n in by_country.most_common()],
        "observations": [r.model_dump(mode="json") for r in rows],
    }
