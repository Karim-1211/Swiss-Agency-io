"""
One-time migration: enables the pgvector extension (safe to run even if
already enabled), adds a real vector(384) column to the services table,
creates a similarity-search index, and backfills embeddings for every
service that already exists.

Run this once from your project root:
    python migrate_add_pgvector.py
"""

from sqlalchemy import text
from database import engine, SessionLocal
import models
import embeddings

with engine.connect() as conn:
    conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
    conn.execute(text("ALTER TABLE services ADD COLUMN IF NOT EXISTS embedding vector(384)"))
    conn.commit()

print("pgvector extension enabled, embedding column added.")

db = SessionLocal()
try:
    services = db.query(models.Service).all()
    print(f"Backfilling embeddings for {len(services)} existing service(s)...")

    for service in services:
        text_to_embed = embeddings.service_text(service.name, service.category, service.description)
        service.embedding = embeddings.compute_embedding(text_to_embed)

    db.commit()
    print("Backfill complete.")
finally:
    db.close()

with engine.connect() as conn:
    conn.execute(text(
        "CREATE INDEX IF NOT EXISTS services_embedding_idx "
        "ON services USING hnsw (embedding vector_cosine_ops)"
    ))
    conn.commit()

print("Similarity search index created. Migration complete.")