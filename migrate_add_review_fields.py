"""
One-time migration: adds project_description and result_metric columns
to the existing agency_reviews table, for structured
"Hired for / Project / Result" review cards.

Run this once from your project root:
    python migrate_add_review_fields.py
"""

from sqlalchemy import text
from database import engine

with engine.connect() as conn:
    conn.execute(text("ALTER TABLE agency_reviews ADD COLUMN IF NOT EXISTS project_description TEXT"))
    conn.execute(text("ALTER TABLE agency_reviews ADD COLUMN IF NOT EXISTS result_metric VARCHAR"))
    conn.commit()

print("Migration complete: agency_reviews now has project_description and result_metric columns.")