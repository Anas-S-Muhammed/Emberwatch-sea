"""Aggregate a population-COUNT raster into occupied H3 cells (resolution 5)."""

import argparse
import os
from pathlib import Path

import geopandas as gpd
import h3
import numpy as np
import rasterio
from rasterio.features import geometry_mask
from rasterio.mask import mask
from shapely.geometry import Polygon, box, mapping

from emberwatch.models import Population
from emberwatch.repository import PostgresRepository


def zonal_population(path: Path, cells: list[str], source: str, year: int) -> dict[str, Population]:
    """Pixel-centre allocation avoids counting a pixel in two neighbouring cells.

    Supply one non-overlapping mosaic covering the analysis region. Values must
    be residents per pixel, NOT density. Missing coverage is never treated as zero.
    """
    result = {}
    with rasterio.open(path) as raster:
        if raster.crs is None or raster.count != 1:
            raise ValueError("Population raster must have a CRS and exactly one count band")
        extent = box(*raster.bounds)
        for cell in cells:
            polygon = Polygon([(lon, lat) for lat, lon in h3.cell_to_boundary(cell)])
            projected = gpd.GeoSeries([polygon], crs=4326).to_crs(raster.crs).iloc[0]
            intersection = projected.intersection(extent)
            if intersection.is_empty:
                continue
            areas = gpd.GeoSeries([projected, intersection], crs=raster.crs).to_crs(6933).area
            extent_coverage = min(1.0, areas.iloc[1] / areas.iloc[0])
            values, transform = mask(raster, [mapping(projected)], crop=True, filled=False)
            inside = geometry_mask([mapping(projected)], values.shape[1:], transform, invert=True)
            valid = inside & ~np.ma.getmaskarray(values[0]) & np.isfinite(values[0].data) & (values[0].data >= 0)
            pixel_coverage = float(valid.sum() / inside.sum()) if inside.sum() else 0
            result[cell] = Population(people=float(values[0].data[valid].sum()), source=source,
                                      year=year, coverage=round(extent_coverage * pixel_coverage, 6))
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--raster", type=Path, required=True)
    parser.add_argument("--source", required=True, help="Dataset title, version and source URL")
    parser.add_argument("--year", type=int, required=True)
    parser.add_argument("--confirm-count-raster", action="store_true", required=True)
    args = parser.parse_args()
    if not os.getenv("DATABASE_URL"):
        parser.error("DATABASE_URL is required")
    repo = PostgresRepository(os.environ["DATABASE_URL"])
    repo.initialize()
    with repo.connect() as conn:
        cells = [r["h3"] for r in conn.execute("SELECT DISTINCT h3 FROM observations WHERE mode='live'")]
    values = zonal_population(args.raster, cells, args.source, args.year)
    repo.save_population(values, "live")
    print(f"Enriched {len(values)} cells; {sum(p.coverage >= .95 for p in values.values())} meet 95% coverage.")


if __name__ == "__main__":
    main()
