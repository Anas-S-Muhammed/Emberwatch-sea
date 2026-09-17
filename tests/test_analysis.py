from datetime import timedelta

from emberwatch.analysis import activity_score, explore, priority_score
from emberwatch.demo import ANCHOR, observations, populations
from emberwatch.models import Population


def test_fixture_is_reproducible():
    assert observations() == observations()
    assert len(observations()) == 1680


def test_scores_are_bounded_and_monotonic():
    assert 0 <= activity_score(100000, 1e12, 0) <= 100
    assert activity_score(20, 100, 0) > activity_score(1, 1, 168)
    assert activity_score(2, 20, 1) > activity_score(2, 20, 24)


def test_missing_population_never_becomes_zero():
    assert priority_score(70, None) is None
    assert priority_score(70, Population(people=100, source="test", year=2020, coverage=.9)) is None
    assert priority_score(70, Population(people=0, source="test", year=2020, coverage=1)) == 49


def test_population_is_counted_once_per_occupied_cell():
    rows = observations()
    population = populations(rows)
    result = explore(rows, population, ANCHOR - timedelta(days=6), ANCHOR, ANCHOR)
    assert result["summary"]["population_in_cells"] == sum(p.people for p in population.values())
    assert sum(z["count"] for z in result["zones"]) == len(rows)
    assert sum(c["count"] for c in result["countries"]) == len(rows)


def test_partial_population_uses_one_ranking_scale():
    rows = observations()
    population = populations(rows)
    population.pop(next(iter(population)))
    result = explore(rows, population, ANCHOR - timedelta(days=7), ANCHOR, ANCHOR)
    assert result["ranked_by"] == "activity"
    assert any(z["priority"] is None for z in result["zones"])
    scores = [z["activity"] for z in result["zones"]]
    assert scores == sorted(scores, reverse=True)


def test_empty_window_has_zero_filled_trend_and_no_population_claim():
    result = explore([], {}, ANCHOR - timedelta(days=6), ANCHOR, ANCHOR)
    assert len(result["trend"]) == 7
    assert all(p["count"] == 0 for p in result["trend"])
    assert result["summary"]["population_in_cells"] is None


def test_geojson_coordinate_order_and_closed_ring():
    rows = observations()[:1]
    result = explore(rows, {}, ANCHOR - timedelta(days=7), ANCHOR, ANCHOR)
    ring = result["zones"][0]["geometry"]["coordinates"][0]
    assert ring[0] == ring[-1]
    assert all(90 < lng < 142 and -11 < lat < 29 for lng, lat in ring)
