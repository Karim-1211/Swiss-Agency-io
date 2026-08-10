"""add search synonyms table

Revision ID: 1a3595d9f71f
Revises: 50600a013159
Create Date: 2026-07-23 00:15:42.795168

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '1a3595d9f71f'
down_revision: Union[str, Sequence[str], None] = '50600a013159'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    # No-op: search_synonyms already exists correctly in the database
    # (it was created by Base.metadata.create_all() before that line was
    # removed from main.py). This migration just records the table's
    # existence in Alembic's history going forward.
    pass


def downgrade() -> None:
    """Downgrade schema."""
    pass