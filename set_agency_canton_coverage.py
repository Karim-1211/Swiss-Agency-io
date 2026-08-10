"""One-time script: sets canton_coverage = "ALL" for every agency, since
digital marketing agencies genuinely aren't limited to their physical
office's canton - most work is remote-friendly regardless of where the
team happens to be based.

This directly fixes a real bug: the AI Advisor's matching engine currently
hard-excludes any agency whose canton_coverage doesn't include the client's
answered canton - so a genuinely good match (e.g. an agency offering real
AI Automation services) could get silently dropped just because its
coverage field was narrow or unset, even if the agency would happily take
the work.

Run once from the project root:
    python set_agency_canton_coverage.py

Safe to re-run any time - it just re-sets every agency to "ALL" again.
"""
from database import SessionLocal
import models


def main():
    db = SessionLocal()
    try:
        agencies = db.query(models.Agency).all()
        updated = 0
        for agency in agencies:
            if agency.canton_coverage != "ALL":
                agency.canton_coverage = "ALL"
                updated += 1
        db.commit()
        print(f"Done. {updated} of {len(agencies)} agencies updated to serve all of Switzerland.")
    finally:
        db.close()


if __name__ == "__main__":
    main()