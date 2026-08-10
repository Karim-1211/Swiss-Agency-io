import schemas

NATIONWIDE_VALUES = {"ALL", "SWITZERLAND", "NATIONWIDE", "CH"}


def agency_serves_canton(agency, canton_code: str) -> bool:
    """Mirrors the frontend's agencyServesCanton logic: prefers canton_coverage
    (where the agency actually takes clients) over canton (just their HQ),
    so a nationwide agency matches every canton filter."""
    if not canton_code:
        return True
    coverage = (agency.canton_coverage or "").strip()
    if not coverage:
        return (agency.canton or "").strip().upper() == canton_code.strip().upper()
    if coverage.upper() in NATIONWIDE_VALUES:
        return True
    covered = [c.strip().upper() for c in coverage.split(",")]
    return canton_code.strip().upper() in covered


def agency_with_rating(agency):
    """Serializes an Agency with its computed average rating and review
    count attached - used anywhere a list of agencies is returned
    (public directory listing, a client's saved agencies, etc.)."""
    review_count = len(agency.reviews)
    average_rating = round(sum(r.rating for r in agency.reviews) / review_count, 1) if review_count else 0
    data = schemas.AgencyResponse.model_validate(agency).model_dump()
    data["average_rating"] = average_rating
    data["review_count"] = review_count
    return data