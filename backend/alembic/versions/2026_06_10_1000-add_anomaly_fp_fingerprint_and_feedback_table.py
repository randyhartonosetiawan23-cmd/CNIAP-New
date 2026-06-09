"""Add is_false_positive/fingerprint to anomaly_events and create anomaly_feedback table

Revision ID: 2026_06_10_add_anomaly_fp_fingerprint
Revises: 2026_06_06_flow_stats_hourly_aggregate
Create Date: 2026-06-10 10:00:00.000000

[DATA INTEGRITY] Alembic Migration
* Review ALL changes before applying to production
* Ensure proper backup before execution
* Test migration on staging environment first
* Monitor execution time for large tables

Req 10.3: Adds fingerprint column to anomaly_events for deduplication.
Req 14.1: Adds is_false_positive column to anomaly_events and creates
          anomaly_feedback table for the operator false-positive feedback loop.
"""
from __future__ import annotations

from typing import Sequence, Union
from uuid import uuid4

from alembic import op
import sqlalchemy as sa
# [CRITICAL] Required for SQLModel custom types (AutoString, etc.)
import sqlmodel

# ==============================================================================
# REVISION IDENTIFIERS
# ==============================================================================
revision: str = "2026_06_10_add_anomaly_fp_fingerprint"
down_revision: Union[str, None] = "2026_06_06_flow_stats_hourly_aggregate"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


# ==============================================================================
# MIGRATION FUNCTIONS
# ==============================================================================

def upgrade() -> None:
    """
    [DATA INTEGRITY] Apply schema changes to database.

    SECURITY CHECKLIST:
    ✓ Review for data loss risks (DROP COLUMN, DROP TABLE, etc.)
    ✓ Check for breaking changes in application code
    ✓ Verify indexes for performance on large tables
    ✓ Ensure proper locking order (prevent deadlocks)
    ✓ Test on staging with production-like data volume
    ✓ Plan rollback strategy if migration fails

    Changes applied:
    - anomaly_events: ADD COLUMN is_false_positive (boolean, not null, default false, indexed)
    - anomaly_events: ADD COLUMN fingerprint (nullable string, indexed)
    - CREATE TABLE anomaly_feedback (id, source_ip, false_positive_count, allow_listed, updated_at)
    """
    # --- anomaly_events: new columns ---
    op.add_column(
        'anomaly_events',
        sa.Column('is_false_positive', sa.Boolean(), nullable=False, server_default='false'),
    )
    op.add_column(
        'anomaly_events',
        sa.Column('fingerprint', sa.String(), nullable=True),
    )
    op.create_index(
        op.f('ix_anomaly_events_is_false_positive'),
        'anomaly_events',
        ['is_false_positive'],
        unique=False,
    )
    op.create_index(
        op.f('ix_anomaly_events_fingerprint'),
        'anomaly_events',
        ['fingerprint'],
        unique=False,
    )

    # --- anomaly_feedback table ---
    op.create_table(
        'anomaly_feedback',
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('source_ip', sqlmodel.sql.sqltypes.AutoString(), nullable=False),
        sa.Column('false_positive_count', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('allow_listed', sa.Boolean(), nullable=False, server_default='false'),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(
        op.f('ix_anomaly_feedback_source_ip'),
        'anomaly_feedback',
        ['source_ip'],
        unique=True,
    )
    op.create_index(
        op.f('ix_anomaly_feedback_allow_listed'),
        'anomaly_feedback',
        ['allow_listed'],
        unique=False,
    )


def downgrade() -> None:
    """
    [DATA INTEGRITY] Revert schema changes.
    !! CRITICAL WARNINGS:
    - Downgrades can be DESTRUCTIVE and cause data loss
    - ALWAYS ensure recent database backup exists
    - Test downgrade path on staging first

    Changes reverted:
    - DROP TABLE anomaly_feedback (data lost)
    - anomaly_events: DROP COLUMN fingerprint (data lost)
    - anomaly_events: DROP COLUMN is_false_positive (data lost)
    """
    # --- anomaly_feedback table ---
    op.drop_index(op.f('ix_anomaly_feedback_allow_listed'), table_name='anomaly_feedback')
    op.drop_index(op.f('ix_anomaly_feedback_source_ip'), table_name='anomaly_feedback')
    op.drop_table('anomaly_feedback')

    # --- anomaly_events: remove new columns ---
    op.drop_index(op.f('ix_anomaly_events_fingerprint'), table_name='anomaly_events')
    op.drop_index(op.f('ix_anomaly_events_is_false_positive'), table_name='anomaly_events')
    op.drop_column('anomaly_events', 'fingerprint')
    op.drop_column('anomaly_events', 'is_false_positive')
