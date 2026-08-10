"""
One-time migration: creates the project_proposals table (Phase 2 -
agency proposals in response to a published ProjectBrief).

Run this once from your project root:
    python migrate_add_project_proposals.py
"""

from sqlalchemy import text
from database import engine

with engine.connect() as conn:
    conn.execute(text("""
        CREATE TABLE IF NOT EXISTS project_proposals (
            id SERIAL PRIMARY KEY,
            project_id INTEGER NOT NULL REFERENCES project_briefs(id) ON DELETE CASCADE,
            agency_id INTEGER NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
            proposal_text TEXT NOT NULL,
            price_estimate VARCHAR,
            timeline_estimate VARCHAR,
            match_score INTEGER,
            match_explanation TEXT,
            status VARCHAR NOT NULL DEFAULT 'submitted',
            created_at TIMESTAMP NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMP NOT NULL DEFAULT NOW()
        )
    """))
    conn.execute(text(
        "CREATE INDEX IF NOT EXISTS ix_project_proposals_project_id ON project_proposals (project_id)"
    ))
    conn.execute(text(
        "CREATE INDEX IF NOT EXISTS ix_project_proposals_agency_id ON project_proposals (agency_id)"
    ))
    conn.execute(text(
        "CREATE UNIQUE INDEX IF NOT EXISTS ix_project_proposals_project_agency "
        "ON project_proposals (project_id, agency_id)"
    ))
    conn.commit()

print("Migration complete: project_proposals table created.")