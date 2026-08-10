"""
One-time migration: adds selected_agency_id to project_briefs (Phase 3,
move 1 - Accept Proposal). Run this once from your project root:
    python migrate_add_selected_agency.py
"""
from sqlalchemy import text
from database import engine

with engine.connect() as conn:
    conn.execute(text("""
        ALTER TABLE project_briefs
        ADD COLUMN IF NOT EXISTS selected_agency_id INTEGER REFERENCES agencies(id) ON DELETE SET NULL
    """))
    conn.commit()
print("Migration complete: selected_agency_id added to project_briefs.")