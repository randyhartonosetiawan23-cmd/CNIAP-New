# ============================================================
# CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-09-04] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Widen device_status traffic projections from INTEGER to BIGINT.
# REASON      : Rust emits i64 traffic rates; INTEGER overflow rolls back the NAS-health status transaction.
# RISK        : ALTER COLUMN requires a brief ACCESS EXCLUSIVE table lock and a downgrade can be lossy once rates exceed int32 capacity.
# MITIGATION  : Widen only, retain the existing column names/contract, use transactional PostgreSQL DDL, and block unsafe downgrade before narrowing.
# TESTING     : Focused model regression test, offline Alembic SQL rendering, and controlled production migration verification required.
# APPROVAL    : Pending explicit migration-execution approval.
# REF         : NAS-TRAFFIC-BIGINT-2026-09-04
# ============================================================

"""Widen DeviceStatus traffic rates to PostgreSQL BIGINT."""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "2026_09_04_device_status_traffic_bigint"
down_revision: str | None = "2026_08_29_nas_flow_hourly"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Widen traffic-rate projections without changing names or nullability."""
    op.execute("SET LOCAL lock_timeout = '5s'")
    op.execute("SET LOCAL statement_timeout = '30s'")
    for column_name in ("traffic_in_bps", "traffic_out_bps"):
        op.alter_column(
            "device_status",
            column_name,
            existing_type=sa.Integer(),
            type_=sa.BigInteger(),
            existing_nullable=True,
            postgresql_using=f"{column_name}::BIGINT",
        )


def downgrade() -> None:
    """Narrow only when every persisted value still fits PostgreSQL INTEGER."""
    op.execute(
        """
        DO $$
        BEGIN
            IF EXISTS (
                SELECT 1
                FROM device_status
                WHERE traffic_in_bps > 2147483647
                   OR traffic_in_bps < -2147483648
                   OR traffic_out_bps > 2147483647
                   OR traffic_out_bps < -2147483648
            ) THEN
                RAISE EXCEPTION
                    'Cannot downgrade device_status traffic columns: values exceed INTEGER range';
            END IF;
        END $$;
        """,
    )
    for column_name in ("traffic_in_bps", "traffic_out_bps"):
        op.alter_column(
            "device_status",
            column_name,
            existing_type=sa.BigInteger(),
            type_=sa.Integer(),
            existing_nullable=True,
            postgresql_using=f"{column_name}::INTEGER",
        )
