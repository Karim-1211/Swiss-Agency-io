"""
One-time migration: adds case_study_reference and sample_work columns to
the existing project_proposals table (Phase 2 follow-up - attaching real
proof to a proposal, not just claims).
Run this once from your project root:
    python migrate_add_proposal_case_study_fields.py
"""
from sqlalchemy import text
from database import engine

with engine.connect() as conn:
    conn.execute(text("""
        ALTER TABLE project_proposals
        ADD COLUMN IF NOT EXISTS case_study_reference JSON,
        ADD COLUMN IF NOT EXISTS sample_work JSON
    """))
    conn.commit()
print("Migration complete: case_study_reference and sample_work columns added to project_proposals.")