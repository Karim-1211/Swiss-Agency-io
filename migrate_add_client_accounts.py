"""
One-time migration: creates the new `clients` and `saved_agencies` tables,
and adds a nullable `client_id` column to the existing `leads` table so a
lead can (optionally) be tied to a logged-in client account.

Run this once from your project root:
    python migrate_add_client_accounts.py
"""

from sqlalchemy import text
from database import engine, Base
import models  # noqa: F401 - import so all models register on Base.metadata

# Creates any tables that don't exist yet (clients, saved_agencies).
# Existing tables (agencies, leads, etc.) are left untouched by this call.
Base.metadata.create_all(bind=engine)

with engine.connect() as conn:
    conn.execute(text("ALTER TABLE leads ADD COLUMN IF NOT EXISTS client_id INTEGER REFERENCES clients(id)"))
    conn.commit()

print("Migration complete: clients and saved_agencies tables created, leads.client_id added.")