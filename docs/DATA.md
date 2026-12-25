# Data onboarding and provenance

## Modes

`DATA_MODE=demo` uses a seeded synthetic scenario anchored at 2026-09-15 23:59:59 UTC. Every view, export and metadata response identifies it as demo data. Coordinates are generated around regional centres and are not scientifically realistic observations. Population counts are deterministic hash-derived fixtures, not WorldPop measurements.

`DATA_MODE=live` queries only real ingested observations in PostgreSQL. It uses the current UTC time for recency. A stale-data notice appears when the latest stored observation is over 24 hours old. Empty data, missing population and a failed database remain explicit.

`DATA_MODE=snapshot` serves one saved NASA FIRMS export from `data/snapshot/` (NOAA-20 VIIRS near real-time, 18 to 25 December 2026, clipped to the bounding box below). It is read into memory at start-up, so no database query or API key is involved. Recency is measured from the newest saved detection, and the view is labelled as a snapshot.

## NASA FIRMS

The pipeline accepts VIIRS confidence flags `l`, `n`, `h` or their full names. MODIS numeric confidence is intentionally rejected to avoid conflating different sensor semantics.

```bash
docker compose --profile tools run --rm pipeline python -m pipeline.ingest --source VIIRS_NOAA20_NRT --days 3
docker compose --profile tools run --rm pipeline python -m pipeline.ingest --source VIIRS_NOAA21_NRT --days 3
docker compose --profile tools run --rm pipeline python -m pipeline.ingest --source VIIRS_SNPP_NRT --days 3
```

Use overlapping retrieval windows safely: identical satellite/time/location records have stable identifiers and `ON CONFLICT DO NOTHING`. Multiple satellites observing the same fire are **not** deduplicated into one event. NRT corrections at an existing identity are not overwritten by this baseline; implementing revision-aware updates is future work.

The bounding box is `92,-11,142,29`. This includes areas outside Southeast Asian country polygons. Natural Earth point-in-polygon joins identify the supported countries; other points remain `Unassigned`. The map is not an authoritative boundary source.

### Archived CSV import

Put a NASA-exported VIIRS CSV at `data/firms.csv`. Preserve its product identity; specify the corresponding `--source`:

```bash
docker compose --profile tools run --rm pipeline python -m pipeline.ingest --csv /inputs/firms.csv --source VIIRS_NOAA20_NRT
```

Minimum columns: `latitude, longitude, acq_date, acq_time, frp, confidence`. Acquisition times such as `42` are padded to `0042`. All timestamps become timezone-aware UTC. Invalid coordinates, times, negative/non-finite FRP and unknown confidence values are rejected. Missing column headers fail the job. The accepted/rejected/duplicate counts are printed and stored in `ingestion_runs`.

The raw CSV is archived by SHA-256 in the `raw_data` Docker volume, mounted at `/app/data/raw`. This preserves provenance without logging the API-key-bearing request URL. The pipeline validates the payload before writing observations. A network or API error does not insert synthetic rows.

## WorldPop / population counts

Population enrichment is a separate optional step. The application does not auto-download a vaguely chosen “latest population” layer. You choose and document the model, coverage and reference year.

1. Download a **population count** GeoTIFF from [WorldPop](https://hub.worldpop.org/). Do not use population density, age fractions, percentages or rendered map tiles.
2. Use one georeferenced, single-band, non-overlapping mosaic covering the intended analysis region. If combining country files, harmonize year, model, resolution, CRS, alignment and nodata semantics first. A global or regional count product can be simpler than country mosaics.
3. Place it at `data/population/sea-count.tif`. The file is ignored by Git.
4. Ingest observations first; population is computed only for occupied H3 cells.

```bash
docker compose --profile tools run --rm pipeline python -m pipeline.population --raster /inputs/population/sea-count.tif --year 2020 --source "WorldPop population count; exact dataset title/version/URL here" --confirm-count-raster
```

Replace the year and source with your actual product. The sample year is not a recommendation to treat 2020 as current.

### What the calculation does

- Projects each H3 polygon into the raster CRS.
- Selects pixels by centre-in-polygon, avoiding double allocation across neighbouring cells.
- Sums finite, nonnegative, unmasked pixel **counts**; it does not multiply by area.
- Estimates coverage as valid selected-pixel fraction × raster-extent intersection fraction. The extent fraction uses equal-area EPSG:6933.
- Suppresses resident estimates and priority when coverage is below 95%.

Country-clipped products often have nodata over neighbouring countries or water. Those cells can legitimately fail coverage. Missing coverage is **not** filled with zero. Coastlines, coarser rasters and cell-edge pixels introduce approximation error. The coverage test is a screening rule, not uncertainty quantification.

Use a complete mosaic: running separate country files can overwrite a border cell's previous estimate with a partial one. The single-mosaic workflow avoids summing overlapping products. Re-run enrichment after new detections introduce new cells.

“Residents in cells” sums non-overlapping occupied H3 cells once each. Under a country filter, a boundary cell can include residents across the border because the entire cell is counted. It is not a national affected-population statistic.

## Bundled geography

`data/countries.geojson` is Natural Earth's public-domain 1:110m admin-0 countries dataset, retrieved from the maintained Natural Earth vector repository. The browser copy removes unused attributes, not geometry:

```bash
node scripts/prepare-basemap.mjs
```

At 1:110m, small countries/islands can be absent. Singapore and Brunei can consequently appear empty or unassigned in real imports. Use a suitable higher-resolution licensed admin layer for substantive country-level work and regenerate the browser asset if desired. Do not infer a lack of activity from generalized coastline gaps.
