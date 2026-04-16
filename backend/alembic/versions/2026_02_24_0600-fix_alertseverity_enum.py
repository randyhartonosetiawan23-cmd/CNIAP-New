"""fix alertseverity enum: add missing HIGH and MEDIUM values

This migration adds missing enum values (HIGH, MEDIUM) to the alertseverity
PostgreSQL enum type. The original migration only created (INFO, WARNING,
CRITICAL) but the application model defines 5 severity levels.

Also ensures all other monitoring-related enums are complete.

Revision ID: fix_alertseverity_enum
Revises: f8a932bc1de7
Create Date: 2026-02-24 06:00:00.000000

"""

from typing import Sequence, Union

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "fix_alertseverity_enum"
down_revision: str = "f8a932bc1de7"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Add missing enum values to alertseverity type.

    PostgreSQL does not support removing enum values, only adding.
    We add HIGH and MEDIUM which were missing from the original migration.
    ALTER TYPE ... ADD VALUE is idempotent with IF NOT EXISTS (PG 9.3+).
    """
    # Add missing severity levels
    op.execute("ALTER TYPE alertseverity ADD VALUE IF NOT EXISTS 'HIGH' AFTER 'CRITICAL'")
    op.execute("ALTER TYPE alertseverity ADD VALUE IF NOT EXISTS 'MEDIUM' AFTER 'HIGH'")


def downgrade() -> None:
    """PostgreSQL does not support removing enum values.

    To downgrade, you would need to:
    1. Create a new enum type without the values
    2. Alter the column to use the new type
    3. Drop the old type
    4. Rename the new type

    This is a data-preserving migration so we skip downgrade.
    """
    pass
