"""add agency profile imports

Revision ID: f6b1a2c3d4e5
Revises: 1d0bf453f882
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "f6b1a2c3d4e5"
down_revision: Union[str, Sequence[str], None] = "1d0bf453f882"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "agency_profile_imports",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("agency_id", sa.Integer(), nullable=False),
        sa.Column("website_url", sa.String(), nullable=False),
        sa.Column("status", sa.String(), nullable=False, server_default="processing"),
        sa.Column("generated_profile", sa.JSON(), nullable=True),
        sa.Column("source_pages", sa.JSON(), nullable=True),
        sa.Column("warnings", sa.JSON(), nullable=True),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.Column("confirmed_at", sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(["agency_id"], ["agencies.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_agency_profile_imports_agency_id",
        "agency_profile_imports",
        ["agency_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_agency_profile_imports_agency_id", table_name="agency_profile_imports")
    op.drop_table("agency_profile_imports")
