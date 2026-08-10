"""
One-time migration: adds contact_name, company_website, and phone columns
to the existing leads table, so leads capture a real contact person,
company site, and phone number - not just an email address.

Run this once from your project root:
    python migrate_add_lead_contact_fields.py
"""

from sqlalchemy import text
from database import engine

with engine.connect() as conn:
    conn.execute(text("ALTER TABLE leads ADD COLUMN IF NOT EXISTS contact_name VARCHAR"))
    conn.execute(text("ALTER TABLE leads ADD COLUMN IF NOT EXISTS company_website VARCHAR"))
    conn.execute(text("ALTER TABLE leads ADD COLUMN IF NOT EXISTS phone VARCHAR"))
    conn.commit()

print("Migration complete: leads now has contact_name, company_website, and phone columns.")