"""add profile builder v2 fields

Revision ID: a7c9e2f41b10
Revises: f6b1a2c3d4e5
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "a7c9e2f41b10"
down_revision: Union[str, Sequence[str], None] = "f6b1a2c3d4e5"
branch_labels = None
depends_on = None

def upgrade() -> None:
    op.add_column("agencies", sa.Column("case_studies", sa.JSON(), nullable=True))
    op.add_column("agencies", sa.Column("certifications", sa.JSON(), nullable=True))
    op.add_column("agencies", sa.Column("team_members", sa.JSON(), nullable=True))
    op.add_column("agencies", sa.Column("profile_seo", sa.JSON(), nullable=True))

def downgrade() -> None:
    op.drop_column("agencies", "profile_seo")
    op.drop_column("agencies", "team_members")
    op.drop_column("agencies", "certifications")
    op.drop_column("agencies", "case_studies")
