"""baseline

Revision ID: 50600a013159
Revises:
Create Date: 2026-07-22 23:05:04.987121

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '50600a013159'
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    # Intentionally left as a no-op. This is a BASELINE migration - the
    # database already matches the models (built up over time via
    # Base.metadata.create_all() and manual migrate_add_*.py scripts).
    # Auto-generate's suggested commands here would have dropped the
    # pgvector HNSW index and silently removed ondelete=CASCADE from
    # several foreign keys - both real regressions, not harmless renames.
    # From this point forward, real schema changes get their own proper
    # migration; this one just marks where we're starting from.
    pass


def downgrade() -> None:
    """Downgrade schema."""
    pass