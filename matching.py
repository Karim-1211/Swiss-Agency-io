"""The weighted agency matching engine - extracted from routers/advisor.py
into its own module so it can be tested in isolation, without dragging in
the ML embeddings model, Ollama client, or PDF generator as side-effect
imports (all of which advisor.py pulls in for other reasons).

Adapted from the roadmap's matching table. "Service alignment" is a flat
25 points for every candidate, since it's already a hard filter - only
agencies offering the recommended category are even considered. "Industry
experience" and "contract preference" from the original table aren't
scored separately - the advisor's current questions don't capture a
client's industry or preferred contract type, so there's no real signal
to weight on. Their combined 14 points were folded into the factors that
do have real data, rather than left unused or faked.
"""
from utils import agency_serves_canton

BUDGET_BOUNDS = {
    "Under CHF 500": (0, 500),
    "CHF 500-1,000": (500, 1000),
    "CHF 1,000-2,500": (1000, 2500),
    "CHF 2,500-5,000": (2500, 5000),
    "CHF 5,000+": (5000, 20000),
}


def _budget_score(budget_range, agency_min, agency_max, max_points):
    bounds = BUDGET_BOUNDS.get(budget_range)
    if not bounds:
        return max_points * 0.5  # client didn't specify - neutral
    c_lo, c_hi = bounds
    if agency_min is None and agency_max is None:
        return max_points * 0.5  # agency hasn't listed pricing - neutral
    a_lo = agency_min if agency_min is not None else 0
    a_hi = agency_max if agency_max is not None else (a_lo * 3 if a_lo else 20000)
    overlap_lo = max(c_lo, a_lo)
    overlap_hi = min(c_hi, a_hi)
    if overlap_hi >= overlap_lo:
        span = max(c_hi - c_lo, 1)
        overlap_ratio = min(1.0, (overlap_hi - overlap_lo) / span)
        return max_points * (0.7 + 0.3 * overlap_ratio)
    gap = overlap_lo - overlap_hi
    denom = max(c_hi, a_hi, 1)
    decay = max(0.0, 1 - gap / denom)
    return max_points * 0.5 * decay


def _language_score(languages_csv, agency_language, max_points):
    if not languages_csv:
        return max_points * 0.55
    client_langs = {l.strip().lower() for l in languages_csv.split(",") if l.strip()}
    if not client_langs:
        return max_points * 0.55
    if agency_language and agency_language.strip().lower() in client_langs:
        return max_points
    return max_points * 0.25


def _availability_score(availability, max_points):
    if availability == "available":
        return max_points
    if availability == "limited":
        return max_points * 0.6
    if availability == "unavailable":
        return 0.0
    return max_points * 0.7  # not set - assume reasonably available


def _project_size_score(client_budget_hi, min_project_size, max_points):
    if not min_project_size:
        return max_points * 0.5
    if client_budget_hi >= min_project_size:
        return max_points
    return max(0.0, max_points * (client_budget_hi / min_project_size))


def _response_score(response_time_hours, max_points):
    if response_time_hours is None:
        return max_points * 0.5
    if response_time_hours <= 2:
        return max_points
    if response_time_hours <= 6:
        return max_points * 0.8
    if response_time_hours <= 24:
        return max_points * 0.5
    return max_points * 0.2


def _reviews_score(average_rating, review_count, max_points):
    if review_count <= 0:
        return max_points * 0.5  # new agency - neutral, not penalized for being new
    return max_points * (average_rating / 5)


def _canton_score(agency, canton, max_points):
    if not canton:
        return max_points * 0.7
    if agency.canton == canton:
        return max_points
    if agency_serves_canton(agency, canton):
        return max_points * 0.75
    return 0.0


def compute_agency_match(agency, budget_range, canton, languages):
    """Returns (score 0-100, plain-language explanation) for one agency.
    Never invented by an LLM - every point here traces back to a real,
    checkable comparison against the agency's actual profile fields."""
    reviews = agency.reviews or []
    review_count = len(reviews)
    average_rating = (sum(r.rating for r in reviews) / review_count) if review_count else 0

    bounds = BUDGET_BOUNDS.get(budget_range, (0, 5000))
    client_budget_hi = bounds[1]

    service_alignment = 25.0
    budget_pts = _budget_score(budget_range, agency.pricing_min, agency.pricing_max, 22)
    canton_pts = _canton_score(agency, canton, 12)
    language_pts = _language_score(languages, agency.language, 15)
    availability_pts = _availability_score(agency.availability, 10)
    project_size_pts = _project_size_score(client_budget_hi, agency.min_project_size, 7)
    response_pts = _response_score(agency.response_time_hours, 5)
    reviews_pts = _reviews_score(average_rating, review_count, 4)

    total = (
        service_alignment + budget_pts + canton_pts + language_pts
        + availability_pts + project_size_pts + response_pts + reviews_pts
    )
    score = round(min(100, max(0, total)))

    # Plain-language explanation built from whichever factors actually
    # scored well - mirrors the roadmap's target style, e.g. "serves
    # Geneva, works in French, fits your budget, currently available".
    parts = []
    if canton and agency.canton == canton:
        parts.append(f"based in {agency.city}")
    elif canton:
        parts.append("serves your area")
    if languages:
        client_langs = {l.strip().lower() for l in languages.split(",") if l.strip()}
        if agency.language and agency.language.strip().lower() in client_langs:
            parts.append(f"works in {agency.language}")
    if budget_pts >= 22 * 0.7:
        parts.append("fits your stated budget")
    if agency.availability == "available":
        parts.append("currently available for new work")
    elif agency.availability == "limited":
        parts.append("has limited capacity right now")
    if review_count > 0 and average_rating >= 4:
        parts.append(f"rated {average_rating:.1f}/5 by past clients")

    explanation = ", ".join(parts) if parts else "matches your recommended service category"
    return score, explanation


def compute_agency_match_evidence(agency, budget_range, canton, languages, recommended_category=None):
    """Returns a structured, row-by-row breakdown of the SAME comparison
    compute_agency_match() already does - nothing new is computed, this
    just exposes the per-factor result instead of collapsing it into one
    score and one sentence. Every row is a real, checkable fact about the
    agency's actual profile - never LLM-generated."""
    reviews = agency.reviews or []
    review_count = len(reviews)
    average_rating = (sum(r.rating for r in reviews) / review_count) if review_count else 0

    bounds = BUDGET_BOUNDS.get(budget_range, (0, 5000))
    client_budget_hi = bounds[1]

    budget_pts = _budget_score(budget_range, agency.pricing_min, agency.pricing_max, 22)
    canton_pts = _canton_score(agency, canton, 12)
    language_pts = _language_score(languages, agency.language, 15)
    availability_pts = _availability_score(agency.availability, 10)
    project_size_pts = _project_size_score(client_budget_hi, agency.min_project_size, 7)
    response_pts = _response_score(agency.response_time_hours, 5)

    rows = []

    rows.append({
        "label": f"Offers {recommended_category}" if recommended_category else "Offers the recommended service",
        "met": True,  # hard filter - only matching-category agencies are ever compared
        "detail": "Confirmed from the agency's listed services.",
    })

    if agency.pricing_min is not None or agency.pricing_max is not None:
        price_text = f"CHF {agency.pricing_min or 0}\u2013{agency.pricing_max or '?'}"
    else:
        price_text = "Pricing not listed"
    rows.append({
        "label": "Fits your budget",
        "met": budget_pts >= 22 * 0.7,
        "detail": price_text,
    })

    if canton and agency.canton == canton:
        canton_detail = f"Based in {agency.city}"
    elif canton and agency_serves_canton(agency, canton):
        canton_detail = "Confirmed to serve your canton"
    elif canton:
        canton_detail = f"Based in {agency.city} - coverage of your canton not confirmed"
    else:
        canton_detail = "Canton not specified"
    rows.append({
        "label": "Serves your canton",
        "met": canton_pts >= 12 * 0.7,
        "detail": canton_detail,
    })

    rows.append({
        "label": "Speaks your language",
        "met": language_pts >= 15 * 0.9,
        "detail": agency.language or "Not specified",
    })

    availability_labels = {"available": "Available now", "limited": "Limited capacity", "unavailable": "Not currently available"}
    rows.append({
        "label": "Currently available",
        "met": agency.availability == "available",
        "detail": availability_labels.get(agency.availability, "Not specified"),
    })

    rows.append({
        "label": "Fits your project size",
        "met": project_size_pts >= 7 * 0.7,
        "detail": f"Minimum project: CHF {agency.min_project_size}" if agency.min_project_size else "No minimum listed",
    })

    rows.append({
        "label": "Fast response time",
        "met": response_pts >= 5 * 0.7,
        "detail": f"Typically responds within {agency.response_time_hours}h" if agency.response_time_hours is not None else "Not specified",
    })

    rows.append({
        "label": "Verified track record",
        "met": review_count > 0 and average_rating >= 4,
        "detail": f"{average_rating:.1f}/5 from {review_count} review{'s' if review_count != 1 else ''}" if review_count else "New agency - no reviews yet",
    })

    return rows