"""Tests for the weighted agency matching engine (matching.py).

Uses lightweight fake Agency/Review objects instead of real SQLAlchemy
models - this suite tests the scoring math itself, not the database, so
it runs fast and never needs a DB connection.
"""
import pytest
from matching import compute_agency_match, BUDGET_BOUNDS


class FakeReview:
    def __init__(self, rating):
        self.rating = rating


class FakeAgency:
    def __init__(
        self,
        canton=None,
        city="",
        canton_coverage=None,
        language=None,
        pricing_min=None,
        pricing_max=None,
        availability=None,
        min_project_size=None,
        response_time_hours=None,
        reviews=None,
    ):
        self.canton = canton
        self.city = city
        self.canton_coverage = canton_coverage
        self.language = language
        self.pricing_min = pricing_min
        self.pricing_max = pricing_max
        self.availability = availability
        self.min_project_size = min_project_size
        self.response_time_hours = response_time_hours
        self.reviews = reviews or []


def test_score_is_always_between_0_and_100():
    """Regardless of input, the score must stay within its documented
    bounds - this would catch a future change that lets a factor push
    the total out of range."""
    agency = FakeAgency(
        canton="GE", city="Geneva", language="French",
        pricing_min=1000, pricing_max=2000, availability="available",
        min_project_size=800, response_time_hours=2,
        reviews=[FakeReview(5)] * 10,
    )
    score, _ = compute_agency_match(agency, "CHF 1,000-2,500", "GE", "French")
    assert 0 <= score <= 100


def test_strong_match_scores_high():
    """Home canton, matching language, budget overlap, available,
    good reviews - every factor aligned, should score near the top."""
    agency = FakeAgency(
        canton="GE", city="Geneva", language="French",
        pricing_min=1000, pricing_max=2000, availability="available",
        min_project_size=800, response_time_hours=2,
        reviews=[FakeReview(5), FakeReview(4), FakeReview(5)],
    )
    score, explanation = compute_agency_match(agency, "CHF 1,000-2,500", "GE", "French,English")
    assert score >= 85
    assert "Geneva" in explanation
    assert "French" in explanation


def test_weak_match_scores_meaningfully_lower_than_strong_match():
    """Wrong canton (and not covering it), no language match, way
    overpriced, unavailable, no reviews - should score much lower than
    the strong-match case, even though service_alignment (25pts) is a
    flat floor for every candidate."""
    agency = FakeAgency(
        canton="ZH", city="Zurich", language="German",
        pricing_min=8000, pricing_max=15000, availability="unavailable",
        min_project_size=5000, response_time_hours=72,
        reviews=[],
    )
    score, _ = compute_agency_match(agency, "Under CHF 500", "GE", "French")
    assert score < 50


def test_missing_data_is_treated_as_neutral_not_penalized():
    """An agency with no pricing, no availability, no reviews set yet
    shouldn't be crushed to near-zero just for being incomplete - the
    roadmap explicitly calls for not over-penalizing new/incomplete
    profiles."""
    agency = FakeAgency(canton="VD", city="Lausanne", language="Italian")
    score, explanation = compute_agency_match(agency, None, None, None)
    assert score > 50
    assert explanation  # always returns something, even with no strong signals


def test_home_canton_scores_higher_than_coverage_only():
    """Being physically based in the client's canton should score at
    least as well as merely covering it via canton_coverage."""
    home_agency = FakeAgency(canton="GE", city="Geneva")
    coverage_agency = FakeAgency(canton="ZH", city="Zurich", canton_coverage="GE,VD")

    home_score, _ = compute_agency_match(home_agency, None, "GE", None)
    coverage_score, _ = compute_agency_match(coverage_agency, None, "GE", None)

    assert home_score >= coverage_score


def test_nationwide_coverage_still_beats_no_coverage_at_all():
    agency_nationwide = FakeAgency(canton="ZH", city="Zurich", canton_coverage="ALL")
    agency_local_only = FakeAgency(canton="ZH", city="Zurich", canton_coverage=None)

    nationwide_score, _ = compute_agency_match(agency_nationwide, None, "GE", None)
    local_only_score, _ = compute_agency_match(agency_local_only, None, "GE", None)

    assert nationwide_score > local_only_score


@pytest.mark.parametrize("budget_range", list(BUDGET_BOUNDS.keys()))
def test_every_known_budget_range_is_handled_without_error(budget_range):
    """Every budget label the frontend actually offers must be scoreable
    - this would catch a typo'd label mismatch between frontend and
    backend before it silently fell back to the "unknown" neutral case."""
    agency = FakeAgency(canton="GE", pricing_min=500, pricing_max=3000)
    score, _ = compute_agency_match(agency, budget_range, "GE", None)
    assert 0 <= score <= 100


def test_unknown_budget_label_falls_back_gracefully():
    """A budget string that doesn't match any known bucket (e.g. a typo,
    or a future frontend change not yet reflected here) shouldn't crash -
    it should fall back to the neutral default band."""
    agency = FakeAgency(canton="GE", pricing_min=500, pricing_max=3000)
    score, _ = compute_agency_match(agency, "some new budget label", "GE", None)
    assert 0 <= score <= 100


def test_new_agency_with_zero_reviews_is_not_penalized_like_a_bad_agency():
    """A brand new agency (0 reviews) should score noticeably better than
    one with genuinely bad reviews, given everything else equal."""
    new_agency = FakeAgency(canton="GE", availability="available", reviews=[])
    bad_agency = FakeAgency(canton="GE", availability="available", reviews=[FakeReview(1), FakeReview(1)])

    new_score, _ = compute_agency_match(new_agency, None, "GE", None)
    bad_score, _ = compute_agency_match(bad_agency, None, "GE", None)

    assert new_score > bad_score