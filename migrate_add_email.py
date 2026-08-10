from sqlalchemy import text
from database import engine

with engine.connect() as conn:
    print("Adding 'email' column to agencies table (if it doesn't already exist)...")
    conn.execute(text("ALTER TABLE agencies ADD COLUMN IF NOT EXISTS email VARCHAR UNIQUE"))
    conn.commit()

    print("Setting a placeholder email for any existing agencies that don't have one...")
    conn.execute(text(
        "UPDATE agencies SET email = 'agency' || id::text || '@example.com' WHERE email IS NULL"
    ))
    conn.commit()

    print("Done. Current agencies and their emails:")
    result = conn.execute(text("SELECT id, name, email FROM agencies ORDER BY id"))
    for row in result:
        print(f"  id={row.id}  name={row.name}  email={row.email}")