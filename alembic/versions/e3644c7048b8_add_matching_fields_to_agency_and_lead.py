"""add matching fields to agency and lead

Revision ID: e3644c7048b8
Revises: 1a3595d9f71f
Create Date: 2026-07-23 01:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'e3644c7048b8'
down_revision: Union[str, Sequence[str], None] = '1a3595d9f71f'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column('agencies', sa.Column('industries', sa.String(), nullable=True))
    op.add_column('agencies', sa.Column('availability', sa.String(), nullable=True))
    op.add_column('agencies', sa.Column('min_project_size', sa.Integer(), nullable=True))
    op.add_column('agencies', sa.Column('contract_types', sa.String(), nullable=True))
    op.add_column('leads', sa.Column('contract_preference', sa.String(), nullable=True))


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('leads', 'contract_preference')
    op.drop_column('agencies', 'contract_types')
    op.drop_column('agencies', 'min_project_size')
    op.drop_column('agencies', 'availability')
    op.drop_column('agencies', 'industries')