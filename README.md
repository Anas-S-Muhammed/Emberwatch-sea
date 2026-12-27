# EmberWatch SEA

### An inspectable geospatial workbench for satellite thermal-anomaly analysis in Southeast Asia

EmberWatch SEA is a full-stack data application that turns VIIRS satellite observations into an interactive, cell-level analytical workspace. It combines validated observations, H3 resolution-5 aggregation, optional population-count enrichment, and transparent heuristic scores so users can inspect where activity clusters, how recent it is, which cells contain residents, and why a cell ranks highly.

> **Scope:** EmberWatch is an analysis portfolio project, not an emergency-warning product. The default dataset is synthetic and explicitly labelled. A VIIRS detection is a thermal anomaly rather than a confirmed wildfire, and resident co-location is not confirmed exposure.

**Next.js · TypeScript · MapLibre · deck.gl · FastAPI · PostgreSQL/PostGIS · GeoPandas · H3 · Docker**

**Live:** <https://emberwatch-sea.vercel.app> (saved NASA FIRMS snapshot, 18 to 25 December 2026; not current fire conditions)

## Value proposition

This project demonstrates an end-to-end geospatial analytics workflow rather than only a map UI. Raw or fixture observations are normalized, deduplicated, assigned to countries with a point-in-polygon join, persisted with spatial indexes, aggregated into H3 cells, and exposed through a FastAPI service. The frontend presents the same filtered dataset as a map, ranked table, metrics, trend chart, cell inspector, and CSV export. Analytical boundaries are visible in the product: missing population remains missing, live mode never silently falls back to demo records, and the score is described as a heuristic rather than a validated prediction.

## Overview

The default demo contains 1,680 deterministic synthetic observations. Those values are test inputs for reproducible software behavior, not findings about current conditions in Southeast Asia. Live ingestion supports the three VIIRS NRT products configured in `pipeline/ingest.py`, retrieves a Southeast Asia bounding box from NASA FIRMS, and stores the raw response hash alongside ingestion counts. Population enrichment is optional and accepts a count raster such as a selected WorldPop product; cells below 95% coverage do not receive a resident estimate.

## Real data snapshot

![EmberWatch showing saved NASA FIRMS detections](docs/images/real-data-snapshot.png)

Besides the synthetic demo, the repository includes one saved NASA FIRMS export: NOAA-20 VIIRS, 18 to 25 December 2026, with 10,292 detections inside the pipeline's bounding box. It needs no API key:

```bash
DATA_MODE=snapshot docker compose up --build
```

On Windows PowerShell:

```powershell
$env:DATA_MODE="snapshot"; docker compose up --build
```

These are real observations but not current fire conditions. No population raster is bundled, so cells are ranked by activity score. Data source: NASA's Fire Information for Resource Management System (FIRMS).

## Hosted snapshot setup

The hosted setup serves the saved FIRMS snapshot without a database, so it differs from the Docker stack, which uses PostGIS. It is two Vercel projects from this repository: the API from the repository root (`app.py`, `requirements.txt`) and the web app from `frontend/` with `API_INTERNAL_URL` set to the API project's URL. After changing the snapshot CSV, rebuild the prebuilt file:

```bash
python scripts/build_snapshot.py
```

## Features

- **Interactive workspace:** Map detections with MapLibre and deck.gl, or switch to a ranked cell table.
- **Consistent filtering:** Filter by country, UTC date window, VIIRS satellite, and confidence category. Queries over 50,000 observations are rejected rather than silently truncated.
- **Cell inspection:** Review detections, high-confidence detections, maximum FRP, resident count, H3 area, coordinates, provenance, and activity or priority score.
- **Transparent metrics:** Activity combines detection count, maximum fire radiative power, and recency. Priority adds a population term only when coverage is at least 95%; otherwise rankings use activity consistently.
- **Population-aware context:** Resident totals are counted once per distinct occupied H3 cell. Missing or insufficient raster coverage is shown as unavailable.
- **Analysis tools:** Compare daily counts and country contributions, export filtered cell-level CSVs, and read the methodology view in the app.
- **Explicit demo/live separation:** Live data requires an explicit FIRMS key and mode switch. Refresh re-queries stored data; it does not invoke NASA or schedule ingestion.

## Tech stack

| Layer | Technologies |
| --- | --- |
| Frontend | Next.js 16, React 19, TypeScript, MapLibre GL, deck.gl, Recharts, Lucide React |
| Backend | FastAPI, Uvicorn, Pydantic, Python 3.12 |
| Geospatial and analysis | GeoPandas, H3, Rasterio, pandas |
| Persistence | PostgreSQL 16 with PostGIS 3.4, Psycopg |
| Delivery and quality | Docker Compose, pytest, Ruff, Playwright, GitHub Actions |

## Architecture and workflow

```mermaid
flowchart TD
    A["NASA FIRMS CSV/API or local CSV"] --> B["Normalize, validate, deduplicate"]
    B --> C["GeoPandas country assignment"]
    C --> D["PostGIS observations and ingestion run"]
    F["Population-count GeoTIFF"] --> G["Raster zonal aggregation"]
    G --> D
    D --> E["Filter and aggregate by H3 resolution 5"]
    E --> H["FastAPI exploration response"]
    H --> I["Next.js workspace: map, table, chart, inspector, CSV"]
```

Observation identity is a SHA-256 hash of satellite, UTC acquisition time, and normalized coordinates, making overlapping ingestion windows idempotent. Country assignment uses bundled Natural Earth boundaries and retains unmatched points as `Unassigned`. The database schema creates spatial, time, country, and H3 indexes. The population pipeline aggregates valid raster cells into occupied H3 cells and records source, year, and coverage metadata.

## Diagrams

### System architecture

```mermaid
flowchart LR
    subgraph Sources["External data"]
        FIRMS["NASA FIRMS<br/>VIIRS NRT"]
        WP["WorldPop<br/>count raster"]
        NE["Natural Earth<br/>boundaries"]
    end
    subgraph Pipeline["Pipeline (Python, GeoPandas, H3, Rasterio)"]
        ING["ingest.py"]
        POP["population.py"]
    end
    subgraph Data["Persistence"]
        DB[("PostgreSQL 16<br/>+ PostGIS 3.4")]
    end
    subgraph Backend["Backend (FastAPI)"]
        API["/v1/explore<br/>/v1/meta<br/>/health"]
        AN["analysis.py<br/>scoring"]
        REPO["Repository<br/>Memory or Postgres"]
    end
    subgraph Frontend["Frontend (Next.js)"]
        UI["Map, table, chart,<br/>inspector, CSV"]
    end
    FIRMS --> ING
    NE --> ING
    WP --> POP
    ING --> DB
    POP --> DB
    DB --> REPO
    REPO --> AN
    AN --> API
    API --> UI
```

### Request flow

```mermaid
sequenceDiagram
    actor User
    participant UI as Next.js workspace
    participant API as FastAPI
    participant Repo as Repository
    participant DB as PostGIS
    User->>UI: Set country, dates, satellite, confidence
    UI->>API: GET /v1/explore (via proxy)
    API->>Repo: query(mode, filters)
    Repo->>DB: Spatial and time-indexed select
    DB-->>Repo: Observations and populations
    Repo-->>API: Rows (rejected if over 50,000)
    API->>API: Aggregate by H3 cell, compute scores
    API-->>UI: Cells, metrics, trend
    UI-->>User: Map, ranked table, inspector
```

### Class diagram

```mermaid
classDiagram
    class Observation {
        +str id
        +float latitude
        +float longitude
        +datetime acquired_at
        +float frp
        +Confidence confidence
        +str satellite
        +str country
        +str h3
        +Mode mode
        +timezone_required(value) datetime
    }
    class Population {
        +float people
        +str source
        +int year
        +float coverage
    }
    class MemoryRepository {
        +query(mode, start, end, country, confidence, satellite, bbox)
        +population(cells, mode)
        +latest(mode)
        +healthy() bool
    }
    class PostgresRepository {
        +connect()
        +initialize(seed)
        +upsert(rows) int
        +query(mode, start, end, country, confidence, satellite, bbox)
        +population(cells, mode)
        +save_population(cells, mode)
        +latest(mode)
        +healthy() bool
    }
    class TooManyRows
    class Analysis {
        +activity_score(count, max_frp, age_hours) float
        +priority_score(activity, population) float
        +explore(rows, populations) dict
    }
    MemoryRepository ..> Observation : returns
    PostgresRepository ..> Observation : stores and returns
    PostgresRepository ..> Population : stores and returns
    PostgresRepository ..> TooManyRows : raises
    Analysis ..> Observation : aggregates
    Analysis ..> Population : enriches
```

## Repository structure

| Path | Purpose |
| --- | --- |
| `frontend/app/` | Next.js workspace, layout, styling, and API proxy |
| `frontend/components/` | Map and methodology components |
| `backend/emberwatch/` | FastAPI routes, models, analysis, demo adapter, and PostGIS repository |
| `pipeline/ingest.py` | VIIRS retrieval/parsing, validation, country assignment, and idempotent loading |
| `pipeline/population.py` | Population-count raster aggregation into H3 cells |
| `database/001_initial.sql` | Database schema, constraints, and spatial indexes |
| `data/countries.geojson` | Bundled country boundaries |
| `tests/` | Python analysis, API, ingestion, raster, and PostGIS tests |
| `frontend/tests/` | Playwright browser specifications |
| `docs/` | Data onboarding, methodology, operations, and validation records |
| `.github/workflows/ci.yml` | Backend, PostGIS, frontend, and browser checks |

## Quick start with Docker

The default demo needs no API key, map token, or population download. Install Docker Desktop with Linux containers, then run from the repository root:

```bash
docker compose up --build
```

Open [http://localhost:3000](http://localhost:3000) for the workspace. The API documentation is at [http://localhost:8000/docs](http://localhost:8000/docs), and health is at [http://localhost:8000/health](http://localhost:8000/health). Ports bind to `127.0.0.1`; PostgreSQL is not published to the host.

Stop without deleting persisted volumes:

```bash
docker compose down
```

Do not use `docker compose down -v` unless you intend to remove those volumes permanently. See [docs/OPERATIONS.md](docs/OPERATIONS.md) for troubleshooting and deployment boundaries.

## Local development without Docker

The repository documents Python 3.12 and Node.js 22+:

```bash
python -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.txt
```

Start the demo API in one terminal:

```bash
python -m uvicorn emberwatch.main:app --app-dir backend --reload --port 8000
```

With no `DATABASE_URL`, demo mode uses the deterministic in-memory fixture. Live mode requires PostgreSQL/PostGIS. In a second terminal:

```bash
cd frontend
npm ci
npm run dev
```

The proxy defaults to `http://127.0.0.1:8000`; override it with `API_INTERNAL_URL` in `frontend/.env.local`. Outside Compose, export environment variables in the shell; Python does not automatically load the root `.env` file.

## Live data and population enrichment

Live ingestion is opt-in:

1. Obtain a NASA FIRMS `FIRMS_MAP_KEY` and keep it out of source control.
2. Copy `.env.example` to `.env` and set the key.
3. Run an ingestion window of one to five days:

   ```bash
   docker compose --profile tools run --rm pipeline python -m pipeline.ingest --days 3
   ```

4. Set `DATA_MODE=live` and recreate the backend:

   ```bash
   docker compose up -d --force-recreate backend
   ```

The command can also use a local CSV with `--csv`; it normalizes required VIIRS fields, rejects invalid rows, assigns countries, archives the raw CSV by SHA-256, and records accepted/rejected/duplicate counts. Recurring ingestion is not built in; use an external scheduler. Follow [docs/DATA.md](docs/DATA.md) before adding a population raster. The population pipeline requires a raster, source description, year, `DATABASE_URL`, and the explicit `--confirm-count-raster` flag.

## Tests and quality checks

```bash
python -m pytest -q
ruff check backend pipeline tests scripts
docker compose --profile test run --rm tests
```

For the frontend:

```bash
cd frontend
npm ci
npm run typecheck
npm run build
npx playwright install chromium
npm run test:e2e
```

PostGIS integration tests use isolated schemas and skip when `TEST_DATABASE_URL` is absent; CI supplies a real PostGIS service. GitHub Actions runs Ruff, pytest, PostGIS integration coverage, TypeScript checks, a production build, and Playwright tests.

## Current status and honest results

The checked-in validation record reports **34 Python tests passed**, **2 PostGIS integration tests skipped** because no PostgreSQL service was available in that development environment, passing Ruff checks, passing Next.js production build and TypeScript checks, and a zero-known-vulnerability frontend dependency audit after the MapLibre update. Browser inspection confirmed the synthetic dataset, summary metrics, chart, and geographic compatibility map rendered.

The complete Compose stack, real PostGIS integration, live NASA retrieval, and a real WorldPop raster were not validated in that environment. The available browser lacked WebGL, so the 2D compatibility map was inspected while the primary MapLibre/deck.gl renderer still needs verification on a WebGL-capable machine. The full Playwright suite is included and configured in CI but was not completed during that delivery. Treat the default demo as a reproducible software fixture, not an empirical assessment of current fire activity.

## Analytical boundaries

- VIIRS detections are thermal anomalies, not confirmed wildfires, unique incidents, burned-area measurements, or heatwave observations.
- FRP is a power measurement in megawatts. It is not temperature, and repeated overpasses must not be interpreted as total fire energy.
- Satellite coverage and confidence affect observation counts; filtering changes the score and ranking.
- Residents in an H3 cell are co-located at the cell level, not necessarily close to an individual detection. This is not a distance-buffer exposure estimate.
- Priority weights and thresholds are design choices. No labels, calibration, predictive validation, smoke-transport model, or vulnerability model is included.
- The implementation is a laptop-scale baseline rather than a global high-throughput service.

## Future improvements

Next steps evidenced in the existing documentation are to build a dated 30-day real-observation snapshot, test ranking sensitivity to H3 resolution, FRP clipping, score weights, and confidence filters, and add richer administrative boundaries, temporal event clustering, and a defensible proximity definition before describing the output as exposure analysis. Public deployment would also require least-privilege database roles, versioned migrations, authentication where appropriate, HTTPS, rate limiting, scheduled ingestion, retention, backups, connection pooling, and operational monitoring.

## Data, licensing, and references

Application code is MIT-licensed. Natural Earth boundaries are public domain. Population rasters are not redistributed in this repository; cite and follow the terms of the selected WorldPop dataset. Fonts are packaged through Fontsource under their bundled licenses. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

[1]: https://firms.modaps.eosdis.nasa.gov/ "NASA FIRMS"
[2]: https://firms.modaps.eosdis.nasa.gov/api/area/ "NASA FIRMS Area API"
[3]: https://hub.worldpop.org/ "WorldPop"
[4]: https://www.naturalearthdata.com/ "Natural Earth"
[5]: https://h3geo.org/ "H3 geospatial indexing system"

External data references: [NASA FIRMS][1], [FIRMS Area API][2], [WorldPop][3], [Natural Earth][4], and [H3][5].
