"""add_performance_indexes

Revision ID: add_performance_idx
Revises: c20ea85dd18a
Create Date: 2026-01-11 23:06:00.000000

Purpose: Add composite indexes for high-frequency queries
- hotspot_vouchers: (status, template_id, created_at) for list queries
- radacct: (acctstarttime) for bandwidth aggregation
- radacct: (acctstoptime) for active session queries
"""

from __future__ import annotations

from typing import Sequence, Union

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "add_performance_idx"
down_revision: Union[str, None] = "c20ea85dd18a"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Add performance indexes for RADIUS and Hotspot domains."""

    # 1. Hotspot Vouchers: Composite index for list queries with filters
    # Benefits: Speeds up GET /hotspot/vouchers with status/template filters
    op.create_index(
        "ix_hotspot_vouchers_list",
        "hotspot_vouchers",
        ["status", "template_id", "created_at"],
        unique=False,
    )

    # 2. RadAcct: Index on acctstarttime for bandwidth aggregation
    # Benefits: Speeds up daily/hourly bandwidth queries
    # Note: Check if index already exists (may be auto-created by FreeRADIUS schema)
    op.execute(
        """
        CREATE INDEX IF NOT EXISTS ix_radacct_acctstarttime
        ON radacct (acctstarttime DESC)
    """
    )

    # 3. RadAcct: Index on acctstoptime for active session queries
    # Benefits: Speeds up "WHERE acctstoptime IS NULL" queries (active sessions)
    op.execute(
        """
        CREATE INDEX IF NOT EXISTS ix_radacct_acctstoptime_null
        ON radacct (acctstoptime)
        WHERE acctstoptime IS NULL
    """
    )

    # 4. RadAcct: Composite index for user usage queries
    # Benefits: Speeds up GET /radius/users/{username}/usage
    op.execute(
        """
        CREATE INDEX IF NOT EXISTS ix_radacct_username_starttime
        ON radacct (username, acctstarttime DESC)
    """
    )


def downgrade() -> None:
    """Remove performance indexes."""

    op.drop_index("ix_hotspot_vouchers_list", table_name="hotspot_vouchers")
    op.execute("DROP INDEX IF EXISTS ix_radacct_acctstarttime")
    op.execute("DROP INDEX IF EXISTS ix_radacct_acctstoptime_null")
    op.execute("DROP INDEX IF EXISTS ix_radacct_username_starttime")
