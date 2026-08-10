"""One-time script: fixes a real bug where pricing_min/pricing_max were
seeded with hourly-rate-shaped numbers (e.g. 80-130) while the AI Advisor's
matching engine (matching.py -> _budget_score) has always compared them
directly against the client's answered MONTHLY budget band (e.g.
"CHF 2,500-5,000"). Comparing an hourly number against a monthly band meant
every budget-fit score was being computed against numbers on the wrong
scale.

This script re-sets pricing_min/pricing_max on the known seeded test
agencies to realistic Swiss monthly retainer ranges (CHF/month), roughly
scaled by team size and years in business. It does NOT touch any agency
it doesn't recognize by name - real agencies who signed up and entered
their own pricing are left alone.

Run once from the project root:
    python set_agency_pricing_monthly.py

Safe to re-run any time - it just re-sets the same known agencies again.
"""
from database import SessionLocal
import models

# name -> (pricing_min, pricing_max) in CHF/month
MONTHLY_RETAINER_RANGES = {
    "Monsoon Digital": (2500, 5500),
    "MediaCharge": (3000, 6000),
    "Task Virtual": (1500, 3500),
    "SEOX GmbH": (2000, 4500),
    "Fire8 Online Marketing und SEO Agentur": (2500, 5000),
    "Digital Leverage": (3500, 7000),
    "Swiss Helden": (2500, 5500),
    "Zumo SEO": (1800, 4000),
    "iGrowth GmbH": (3000, 6500),
    "Otternative Marketing GmbH": (2000, 4500),
}


def main():
    db = SessionLocal()
    try:
        agencies = db.query(models.Agency).all()
        updated = []
        skipped = []
        for agency in agencies:
            range_ = MONTHLY_RETAINER_RANGES.get(agency.name)
            if range_ is None:
                skipped.append(agency.name)
                continue
            agency.pricing_min, agency.pricing_max = range_
            updated.append(agency.name)
        db.commit()
        print(f"Updated {len(updated)} agencies to monthly retainer pricing:")
        for name in updated:
            lo, hi = MONTHLY_RETAINER_RANGES[name]
            print(f"  - {name}: CHF {lo}-{hi}/month")
        if skipped:
            print(f"\nLeft {len(skipped)} agencies untouched (not in the known seed list):")
            for name in skipped:
                print(f"  - {name}")
    finally:
        db.close()


if __name__ == "__main__":
    main()