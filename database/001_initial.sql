CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS observations (
    id TEXT PRIMARY KEY,
    latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
    longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    acquired_at TIMESTAMPTZ NOT NULL,
    frp DOUBLE PRECISION NOT NULL CHECK (frp >= 0),
    confidence TEXT NOT NULL CHECK (confidence IN ('low', 'nominal', 'high')),
    satellite TEXT NOT NULL,
    country TEXT NOT NULL,
    h3 TEXT NOT NULL,
    mode TEXT NOT NULL CHECK (mode IN ('demo', 'live')),
    geom geometry(Point, 4326) GENERATED ALWAYS AS
        (ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)) STORED
);
CREATE INDEX IF NOT EXISTS observations_geom_idx ON observations USING GIST (geom);
CREATE INDEX IF NOT EXISTS observations_time_idx ON observations (mode, acquired_at DESC);
CREATE INDEX IF NOT EXISTS observations_h3_idx ON observations (h3);
CREATE INDEX IF NOT EXISTS observations_country_idx ON observations (country);

CREATE TABLE IF NOT EXISTS population_cells (
    h3 TEXT NOT NULL,
    mode TEXT NOT NULL CHECK (mode IN ('demo', 'live')),
    people DOUBLE PRECISION NOT NULL CHECK (people >= 0),
    source TEXT NOT NULL,
    year INTEGER NOT NULL,
    coverage DOUBLE PRECISION NOT NULL CHECK (coverage BETWEEN 0 AND 1),
    PRIMARY KEY (h3, mode)
);

CREATE TABLE IF NOT EXISTS ingestion_runs (
    id BIGSERIAL PRIMARY KEY,
    completed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    source TEXT NOT NULL,
    accepted INTEGER NOT NULL,
    rejected INTEGER NOT NULL,
    duplicate_count INTEGER NOT NULL,
    raw_sha256 TEXT NOT NULL
);
