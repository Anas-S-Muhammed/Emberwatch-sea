"""Runs against an isolated schema, never truncates existing user tables."""

import os
import uuid
from datetime import timedelta

import psycopg
import pytest
from psycopg import sql
from psycopg.rows import dict_row

from emberwatch.demo import ANCHOR, observations, populations
from emberwatch.repository import PostgresRepository

pytestmark = pytest.mark.integration


@pytest.fixture
def repo():
    url = os.getenv("TEST_DATABASE_URL")
    if not url:
        pytest.skip("Set TEST_DATABASE_URL to run real PostGIS integration tests")
    schema = "test_emberwatch_" + uuid.uuid4().hex
    with psycopg.connect(url) as conn:
        conn.execute("CREATE EXTENSION IF NOT EXISTS postgis")
        conn.execute(sql.SQL("CREATE SCHEMA {}").format(sql.Identifier(schema)))

    class IsolatedRepository(PostgresRepository):
        def connect(self):
            return psycopg.connect(self.url, row_factory=dict_row,
                                   options=f"-c search_path={schema},public -c statement_timeout=15000")

    repository = IsolatedRepository(url)
    try:
        repository.initialize()
        yield repository
    finally:
        with psycopg.connect(url) as conn:
            conn.execute(sql.SQL("DROP SCHEMA {} CASCADE").format(sql.Identifier(schema)))


def test_roundtrip_idempotency_and_spatial_filter(repo):
    rows = observations()[:30]
    assert repo.upsert(rows) == 30
    assert repo.upsert(rows) == 0
    result = repo.query("demo", ANCHOR - timedelta(days=7), ANCHOR, "Indonesia", "all", "all", [100, -6, 120, 6])
    assert len(result) == 30
    assert repo.latest("demo") == max(r.acquired_at for r in rows)
    assert repo.query("live", ANCHOR - timedelta(days=7), ANCHOR, None, "all", "all") == []


def test_population_roundtrip(repo):
    pop = populations(observations()[:5])
    repo.save_population(pop, "demo")
    assert repo.population(list(pop), "demo") == pop
    assert repo.population(list(pop), "live") == {}
