"""
One-time migration: adds client_hidden to leads - lets a client hide a
lead from their own "My requests" view without deleting it or affecting
the agency's own dashboard, which still needs its full history.
Run this once from your project root:
    python migrate_add_lead_client_hidden.py
"""
from sqlalchemy import text
from database import engine

with engine.connect() as conn:
    conn.execute(text("""
        ALTER TABLE leads
        ADD COLUMN IF NOT EXISTS client_hidden BOOLEAN NOT NULL DEFAULT FALSE
    """))
    conn.commit()
print("Migration complete: client_hidden added to leads.")