"""Add missing automation snapshot, rollback history, and device_groups tables.

These tables are defined in SQLModel but were not covered by any prior migration.
They were created via SQLModel.create_all() in dev/staging environments.
This migration brings them under Alembic version control using IF NOT EXISTS
to be idempotent for existing databases.

Revision ID: add_missing_automation_topology
Revises: add_model_metrics_history
Create Date: 2026-03-04 10:00:00.000000
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

# revision identifiers
revision: str = "add_missing_automation_topology"
down_revision: Union[str, None] = "add_model_metrics_history"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # ==========================================================================
    # 1. device_groups
    # Logical grouping of NAS devices (topology domain).
    # Full definition: backend/app/domains/topology/models/group_model.py
    # ==========================================================================
    op.execute("""
        CREATE TABLE IF NOT EXISTS device_groups (
            id          SERIAL PRIMARY KEY,
            name        VARCHAR(100) NOT NULL,
            description VARCHAR(500),
            group_type  VARCHAR(50),
            tags        JSONB NOT NULL DEFAULT '{}'::jsonb,

            CONSTRAINT uq_device_groups_name UNIQUE (name)
        );
    """)
    op.execute("""
        CREATE INDEX IF NOT EXISTS ix_device_groups_name
        ON device_groups (name);
    """)
    op.execute("""
        CREATE INDEX IF NOT EXISTS ix_device_groups_group_type
        ON device_groups (group_type)
        WHERE group_type IS NOT NULL;
    """)
    op.execute("""
        CREATE INDEX IF NOT EXISTS ix_device_groups_tags
        ON device_groups USING gin (tags);
    """)

    # ==========================================================================
    # 2. automation_config_snapshot
    # Stores device config before deployments to enable rollback.
    # Full definition: backend/app/domains/automation/models/config_snapshot.py
    # ==========================================================================
    op.execute("""
        CREATE TABLE IF NOT EXISTS automation_config_snapshot (
            id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            device_id           INTEGER NOT NULL,
            device_name         VARCHAR(255) NOT NULL,
            config_type         VARCHAR(50) NOT NULL DEFAULT 'running',
            config_content      TEXT NOT NULL,
            triggered_by        VARCHAR(100) NOT NULL DEFAULT 'system',
            deployment_job_id   UUID,
            created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
    """)
    op.execute("""
        CREATE INDEX IF NOT EXISTS ix_auto_snapshot_device_id
        ON automation_config_snapshot (device_id);
    """)
    op.execute("""
        CREATE INDEX IF NOT EXISTS ix_auto_snapshot_created_at
        ON automation_config_snapshot (created_at DESC);
    """)
    op.execute("""
        CREATE INDEX IF NOT EXISTS ix_auto_snapshot_deployment_job
        ON automation_config_snapshot (deployment_job_id)
        WHERE deployment_job_id IS NOT NULL;
    """)

    # ==========================================================================
    # 3. automation_rollback_history
    # Tracks all rollback attempts and results.
    # Full definition: backend/app/domains/automation/models/config_snapshot.py
    # ==========================================================================
    op.execute("""
        DO $$
        BEGIN
            IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'rollbackstatus') THEN
                CREATE TYPE rollbackstatus AS ENUM (
                    'pending',
                    'in_progress',
                    'success',
                    'failed',
                    'cancelled'
                );
            END IF;
        END $$;
    """)
    op.execute("""
        CREATE TABLE IF NOT EXISTS automation_rollback_history (
            id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            snapshot_id     UUID NOT NULL
                REFERENCES automation_config_snapshot(id)
                ON DELETE CASCADE,
            device_id       INTEGER NOT NULL,
            device_name     VARCHAR(255) NOT NULL,
            reason          TEXT NOT NULL,
            initiated_by    VARCHAR(100) NOT NULL,
            status          rollbackstatus NOT NULL DEFAULT 'pending',
            error_message   TEXT,
            started_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            finished_at     TIMESTAMPTZ
        );
    """)
    op.execute("""
        CREATE INDEX IF NOT EXISTS ix_rollback_history_snapshot_id
        ON automation_rollback_history (snapshot_id);
    """)
    op.execute("""
        CREATE INDEX IF NOT EXISTS ix_rollback_history_device_id
        ON automation_rollback_history (device_id);
    """)
    op.execute("""
        CREATE INDEX IF NOT EXISTS ix_rollback_history_status
        ON automation_rollback_history (status);
    """)
    op.execute("""
        CREATE INDEX IF NOT EXISTS ix_rollback_history_started_at
        ON automation_rollback_history (started_at DESC);
    """)

    # ==========================================================================
    # 4. Comment: migration_source marker
    # Mark that these tables are now under Alembic control.
    # Previously created via SQLModel.create_all() in early environments.
    # ==========================================================================
    op.execute("""
        COMMENT ON TABLE device_groups IS
            'Alembic-managed since 2026-03-04 (was SQLModel.create_all)';
    """)
    op.execute("""
        COMMENT ON TABLE automation_config_snapshot IS
            'Alembic-managed since 2026-03-04 (was SQLModel.create_all)';
    """)
    op.execute("""
        COMMENT ON TABLE automation_rollback_history IS
            'Alembic-managed since 2026-03-04 (was SQLModel.create_all)';
    """)


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS automation_rollback_history CASCADE;")
    op.execute("DROP TABLE IF EXISTS automation_config_snapshot CASCADE;")
    op.execute("DROP TABLE IF EXISTS device_groups CASCADE;")
    op.execute("DROP TYPE IF EXISTS rollbackstatus;")
