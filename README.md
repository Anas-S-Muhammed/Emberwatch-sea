# EmberWatch SEA

### A geospatial workbench for satellite thermal-anomaly analysis.

EmberWatch connects VIIRS detections, H3 spatial aggregation and population-count rasters in an interactive map of Southeast Asia. It is designed to make the analytical choices inspectable: where observations cluster, how recent they are, which cells contain residents, and why a cell ranks highly.

**Next.js · TypeScript · MapLibre · deck.gl · FastAPI · PostGIS · GeoPandas · H3 · Docker**

> This is an analysis portfolio project, not an emergency-warning product. The default dataset is **synthetic and explicitly labelled**. Satellite detections are not confirmed wildfires; resident co-location is not confirmed exposure.

## Run it

Install and start Docker Desktop with Linux containers, then open a terminal inside this folder:

```bash
docker compose up --build
```

Open **[localhost:3000](http://localhost:3000)**. The demo needs no API key, map token or population download. The first build downloads container images and dependencies; subsequent starts reuse them.

| Local service | Address |
| --- | --- |
| Map workspace | http://localhost:3000 |
| API documentation | http://localhost:8000/docs |
| API health | http://localhost:8000/health |

Ports bind to `127.0.0.1`, not your entire network. PostgreSQL has no host port. Demo data is seeded idempotently into PostGIS when the backend starts.

Stop without deleting your database:

```bash
docker compose down
```

**Windows:** these commands work in PowerShell. If Docker reports a WSL/virtualization problem, resolve Docker Desktop setup first. Give Docker roughly 4 GB of available RAM for a comfortable build; exact use depends on the machine. Apple Silicon may require emulation for the selected PostGIS image. See [Troubleshooting](docs/OPERATIONS.md).

## What you can do

- Explore thermal detections sized by fire radiative power, scored H3 cells, or resident-count cells.
- Filter by country, UTC date window, VIIRS satellite and confidence category.
- Select a detection or watchlist row to inspect its cell, score, area, population provenance and observation counts.
- Compare daily observation counts and country contributions under the same filters.
- Search the cell ranking and export filtered cell-level CSVs with an explicit data-mode column.
- Read the scoring methodology in the app, including the limitations behind every metric.

The basemap and fonts are bundled. Rendering does not depend on a paid tile provider or an external font CDN. Country shapes are intentionally coarse: this is a regional analytical surface, not street-level navigation.

## Why this is a data project, not just a map

| Decision | Implementation | Why it matters |
| --- | --- | --- |
| Spatial unit | H3 resolution 5, exact cell area in inspector | Reproducible aggregation without latitude/longitude bin distortions |
| Observation identity | SHA-256 of satellite, UTC time and normalized coordinates | Re-running overlapping ingestion windows does not duplicate identical records |
| Country assignment | GeoPandas point-in-polygon join | Classification is based on boundaries, not guessed coordinate boxes |
| Missing population | Coverage tracked; under 95% becomes unavailable | Unknown is not silently reported as zero |
| Population totals | One count per distinct occupied cell | Repeated detections do not multiply resident totals |
| Comparable rankings | Use priority only when all visible cells have valid population; otherwise use activity throughout | Avoids comparing different score scales |
| Database | PostGIS point geometry, GiST index, time/country/H3 indexes | Spatial filters execute against indexed geographic data |
| Scientific scope | Documented heuristic, not an ML risk model | Claims remain proportional to the evidence |

The default fixture has 1,680 observations. These numbers are software-test inputs, not findings about Southeast Asia. Before presenting this as empirical analysis, ingest real observations, attach a dated population product, and write a short findings report using that snapshot.

## Architecture

```mermaid
flowchart TD
    A["NASA FIRMS CSV / API"] --> B["Python ingestion + validation"]
    B --> C["PostGIS observations"]
    D["Population-count GeoTIFF"] --> E["Raster zonal aggregation"]
    C --> E
    E --> F["H3 population cells"]
    C --> G["FastAPI analysis"]
    F --> G
    G --> H["Next.js same-origin proxy"]
    H --> I["MapLibre + deck.gl workspace"]
```

The browser never receives a NASA key or database connection string. It calls a read-only Next.js proxy with a fixed endpoint allowlist. Ingestion is a separate CLI container, not a publicly exposed mutation endpoint.

### Repository guide

| Path | Purpose |
| --- | --- |
| `frontend/app/` | Workspace, methodology route, API proxy, visual system |
| `frontend/components/GeoMap.tsx` | MapLibre basemap and deck.gl layers |
| `backend/emberwatch/analysis.py` | Spatial aggregation and transparent scoring |
| `backend/emberwatch/repository.py` | PostGIS persistence and explicit test/demo memory adapter |
| `pipeline/ingest.py` | VIIRS parsing, validation, country assignment and idempotent load |
| `pipeline/population.py` | Population-count raster aggregation into occupied cells |
| `database/001_initial.sql` | Schema, constraints and spatial indexes |
| `tests/` | API, analysis, ingestion, raster and PostGIS tests |
| `frontend/tests/` | Playwright browser specifications and synthetic API fixtures |
| `.github/workflows/ci.yml` | Python tests, PostGIS integration, frontend build and browser tests |
| `docs/` | Data onboarding, methodology, operations and validation record |

## Connect real NASA data

1. Get a free [NASA FIRMS MAP_KEY](https://firms.modaps.eosdis.nasa.gov/api/area/).
2. Copy `.env.example` to `.env` and set `FIRMS_MAP_KEY`. Keep the key out of source control.
3. Run an ingestion job:

```bash
docker compose --profile tools run --rm pipeline python -m pipeline.ingest --days 3
```

4. Change `DATA_MODE=live` in `.env`, then recreate the backend:

```bash
docker compose up -d --force-recreate backend
```

The frontend reads the mode from the backend; no frontend rebuild is necessary. Demo and live rows are stored separately. Live mode can legitimately be empty and **never falls back to demo records**.

The API request retrieves a bounding box around Southeast Asia; points outside the selected country boundaries are retained as `Unassigned`. The baseline supports the three VIIRS NRT products, not MODIS. Each API call uses 1–5 days as specified by FIRMS. Ingestion is run on demand; use an external scheduler for recurring refreshes. The refresh button reloads stored data, **not** NASA.

Population is optional. Without a population raster, the live map uses activity scores and displays missing resident estimates honestly. Follow [Data onboarding](docs/DATA.md) to add a WorldPop count raster, choose a reference year, and understand coastal coverage.

## Local development without Docker

Requires Python 3.12 and Node.js 22+. From the repository root:

```bash
python -m venv .venv
# macOS / Linux:
source .venv/bin/activate
# Windows PowerShell instead:
# .\.venv\Scripts\Activate.ps1
python -m pip install -r backend/requirements.txt
```

Start the demo API in terminal one:

```bash
python -m uvicorn emberwatch.main:app --app-dir backend --reload --port 8000
```

With no `DATABASE_URL`, the default demo mode uses the same deterministic fixture in memory. This is an explicit development adapter, not a silent database-failure fallback. Live mode requires PostgreSQL/PostGIS.

Start the frontend in terminal two:

```bash
cd frontend
npm ci
npm run dev
```

The proxy defaults to `http://127.0.0.1:8000`; override `API_INTERNAL_URL` in `frontend/.env.local` if necessary. Python does not automatically load the root `.env` outside Compose: set environment variables in your shell.

## Tests and quality checks

```bash
# Repository root, Python environment activated:
python -m pytest -q
ruff check backend pipeline tests scripts

# Real PostGIS tests through Compose (isolated test schemas):
docker compose --profile test run --rm tests

# Frontend:
cd frontend
npm ci
npm run typecheck
npm run build
npx playwright install chromium
npm run test:e2e
```

Browser tests start the demo API and built frontend automatically. Python must be available on `PATH` with backend dependencies installed. Two PostGIS integration tests skip when `TEST_DATABASE_URL` is not set. CI supplies a real PostGIS service. The CI workflow is included, but has not been run on your GitHub account.

See [Validation record](docs/VALIDATION.md) for exactly what was and was not executed during delivery. Do not confuse checked-in tests with tests that have passed in your deployment.

## Analytical boundaries

- A VIIRS detection is a thermal anomaly, not a confirmed wildfire, unique incident, burned-area measurement, or heatwave observation.
- FRP is a power measurement in MW. It is not temperature; summed observations over repeated overpasses are not total fire energy.
- Satellite coverage and confidence affect observation counts. Filtering changes the score and ranking.
- Residents in occupied H3 cells are not necessarily close to the individual detection; H3 resolution 5 cells are large. This is co-location, not a distance-buffer exposure estimate.
- Priority weights and thresholds are design choices. No labels, calibration, predictive validation, smoke transport or vulnerability model are included.
- The 50,000-row query limit returns an explicit validation error rather than silently truncating data. This is a laptop-scale baseline, not a global high-throughput service.

## Next steps worth doing

1. Record a real 30-day analysis window through repeated/archived imports; compare patterns within the same satellite product.
2. Test ranking sensitivity to H3 resolution, FRP clipping, score weights and exclusion of low-confidence detections.
3. Add richer administrative boundaries, temporal event clustering and a defensible proximity definition before calling this exposure analysis.
4. For public deployment: least-privilege database roles, proper migrations, authentication if needed, HTTPS, query rate limits, job scheduling, retention and backups.

## Data and licensing

Application code is MIT-licensed. Natural Earth boundaries are public domain. Population rasters are not redistributed in this repo; cite and follow the terms of the specific WorldPop dataset you use. Fonts are packaged through Fontsource under their bundled licenses. See [Third-party notices](THIRD_PARTY_NOTICES.md).

**Sources:** [NASA FIRMS](https://firms.modaps.eosdis.nasa.gov/) · [FIRMS Area API](https://firms.modaps.eosdis.nasa.gov/api/area/) · [WorldPop](https://hub.worldpop.org/) · [Natural Earth](https://www.naturalearthdata.com/) · [H3](https://h3geo.org/)
