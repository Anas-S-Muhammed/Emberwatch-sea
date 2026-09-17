# Operations and troubleshooting

## Startup

Compose starts PostGIS, waits for database health, then starts the API and frontend. The API installs the idempotent baseline schema and seeds demo rows only in demo mode. The frontend uses a runtime same-origin proxy, so the browser never needs Docker's internal hostname.

```bash
docker compose ps
docker compose logs --tail=100 backend frontend
```

The bundled password is a local development default. Do not expose these services publicly using it. To change credentials before first startup, create `.env` from `.env.example`. Use a URL-safe password or URL-encode special characters in a customized connection URL. Changing `POSTGRES_PASSWORD` after an existing database volume has initialized does **not** rotate its database password.

## Common issues

| Symptom | Check |
| --- | --- |
| Docker daemon unavailable | Start Docker Desktop; select Linux containers. Windows may need WSL2/virtualization enabled. |
| Port 3000 already in use | Change the host side to `127.0.0.1:3001:3000` in Compose. |
| Backend cannot reach database | Read database health/logs and verify password matches the initialized volume. |
| Blank/failed map | Enable hardware acceleration/WebGL. The Ranked zones table remains available. No map token is required. |
| No live observations | Confirm a successful ingestion job, live mode, UTC filters and latest observation timestamp. |
| Residents show a dash | No population raster or less than 95% valid coverage. Follow DATA.md. |
| Very slow large query | Narrow country/date/bbox. The API rejects over 50,000 observations rather than truncating. |
| Apple Silicon PostGIS image mismatch | Add `platform: linux/amd64` to the database service if emulation is available, or select a verified native PostGIS image. |
| Raw archive permission error | Use the default named `raw_data` volume. If replacing it with a Linux bind mount, provide write permission to container UID 10001. |

## Test isolation

PostGIS integration tests create a uniquely named `test_emberwatch_*` schema and remove only that schema afterwards. They do not truncate application tables. Use a disposable test database and test credentials regardless.

## Data persistence

`postgres_data` holds observations and population aggregates. `raw_data` holds raw source CSVs. Ordinary `docker compose down` preserves both. **Do not run `docker compose down -v` unless you explicitly want to permanently remove those volumes.** Source downloads under your local `data/` folder are mounted read-only into pipeline jobs.

## What “refresh” means

The UI refresh button re-queries the database. It does not invoke NASA or schedule ingestion. For recurring ingestion, use a scheduler you control (for example a scheduled CI job on a self-hosted runner or a host timer) to run the pipeline with an overlapping 1–5-day window. Keep the MAP_KEY in secret storage. There is no hidden background monitoring in this repo.

## Deployment boundary

This project has production-shaped separation of concerns but is not production-hardened. Before external exposure:

- Separate schema-owner, ingestion and read-only API database roles.
- Replace startup schema initialization with versioned migrations.
- Add HTTPS, authentication where appropriate, rate limiting and restrictive ingress.
- Keep secrets out of logs and frontend build variables.
- Add database connection pooling, scheduled ingestion, retries for rate limiting, retention and backups.
- Use spatial tiles or server-side aggregation for larger observation volumes.
- Monitor freshness, ingestion rejection rates, source changes and raster coverage.
- Review dependency advisories and pin tested container image digests.

No telemetry or third-party map tiles are required by the application itself. Next.js telemetry is disabled in its container.

## UI-only fixture preview

For a restricted Node-only review environment, `npm run dev` **at the repository root** starts a separate UI fixture adapter and the frontend on port 4173. This is not the normal application command and never runs in Compose.

The fixtures are generated from the actual FastAPI demo responses by `scripts/preview-fixtures.py`. They support default, Malaysia, Singapore, high-confidence-only and three-day-only views. Unsupported combinations return an explicit error. This preview exists to check layout and interaction when Python cannot run in the preview host. It does not validate the database, ingestion, or full proxy-to-Python path.

For complete local development, run the Python API and use `npm run dev` **inside `frontend/`** as described in the README.
