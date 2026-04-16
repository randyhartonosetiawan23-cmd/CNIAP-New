"""Stabilize DB: FK constraints, flow_stats tables, full_name default

This migration addresses several stability issues found in production logs:

1. **flow_stats_1min / flow_stats_5min** — TimescaleDB hypertables for the
   Rust Engine's NetFlow aggregation. Previously created only by the Rust
   engine at startup, now ensured by Alembic for reliability.

2. **FK ON DELETE** — auth_attempts.user_id and audit_logs.user_id now use
   ON DELETE SET NULL (prevents FK violations when users are deleted).
   password_reset_tokens.user_id now uses ON DELETE CASCADE.

3. **admin_users.full_name** — Added server_default so rows inserted without
   explicit full_name won't trigger NOT NULL violation.

Revision ID: stabilize_db_fk_flow
Revises: fix_alertseverity_enum
Create Date: 2026-03-01 08:00:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = "stabilize_db_fk_flow"
down_revision: Union[str, None] = "fix_alertseverity_enum"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # ==========================================================================
    # 1. Create flow_stats hypertables (if not exist)
    # ==========================================================================
    op.execute("""
        CREATE TABLE IF NOT EXISTS flow_stats_1min (
            time        TIMESTAMPTZ NOT NULL,
            src_ip      INET        NOT NULL,
            dst_ip      INET        NOT NULL,
            src_port    INTEGER     NOT NULL,
            dst_port    INTEGER     NOT NULL,
            protocol    SMALLINT    NOT NULL,
            packets     BIGINT      NOT NULL,
            bytes       BIGINT      NOT NULL,
            flow_count  INTEGER     NOT NULL DEFAULT 1
        );
    """)
    op.execute("""
        CREATE TABLE IF NOT EXISTS flow_stats_5min (
            time        TIMESTAMPTZ NOT NULL,
            src_ip      INET        NOT NULL,
            dst_ip      INET        NOT NULL,
            src_port    INTEGER     NOT NULL,
            dst_port    INTEGER     NOT NULL,
            protocol    SMALLINT    NOT NULL,
            packets     BIGINT      NOT NULL,
            bytes       BIGINT      NOT NULL,
            flow_count  INTEGER     NOT NULL DEFAULT 1
        );
    """)

    # Convert to TimescaleDB hypertables (idempotent)
    op.execute(
        "SELECT create_hypertable('flow_stats_1min', 'time', if_not_exists => TRUE);"
    )
    op.execute(
        "SELECT create_hypertable('flow_stats_5min', 'time', if_not_exists => TRUE);"
    )

    # Retention policies (idempotent)
    op.execute(
        "SELECT add_retention_policy('flow_stats_1min', INTERVAL '7 days', if_not_exists => TRUE);"
    )
    op.execute(
        "SELECT add_retention_policy('flow_stats_5min', INTERVAL '30 days', if_not_exists => TRUE);"
    )

    # Compression policies
    op.execute("""
        ALTER TABLE flow_stats_1min SET (
            timescaledb.compress,
            timescaledb.compress_segmentby = 'src_ip,dst_ip',
            timescaledb.compress_orderby = 'time DESC'
        );
    """)
    op.execute("""
        ALTER TABLE flow_stats_5min SET (
            timescaledb.compress,
            timescaledb.compress_segmentby = 'src_ip,dst_ip',
            timescaledb.compress_orderby = 'time DESC'
        );
    """)
    op.execute(
        "SELECT add_compression_policy('flow_stats_1min', INTERVAL '1 day', if_not_exists => TRUE);"
    )
    op.execute(
        "SELECT add_compression_policy('flow_stats_5min', INTERVAL '7 days', if_not_exists => TRUE);"
    )

    # ==========================================================================
    # 2. Fix FK constraints — ON DELETE SET NULL / CASCADE
    # ==========================================================================

    # auth_attempts.user_id → SET NULL
    op.execute("""
        DO $$
        BEGIN
            IF EXISTS (
                SELECT 1 FROM information_schema.table_constraints
                WHERE constraint_name = 'auth_attempts_user_id_fkey'
                  AND table_name = 'auth_attempts'
            ) THEN
                ALTER TABLE auth_attempts DROP CONSTRAINT auth_attempts_user_id_fkey;
            END IF;
        END $$;
    """)
    op.execute("""
        ALTER TABLE auth_attempts
            ADD CONSTRAINT auth_attempts_user_id_fkey
            FOREIGN KEY (user_id) REFERENCES admin_users(id) ON DELETE SET NULL;
    """)

    # audit_logs.user_id → SET NULL
    op.execute("""
        DO $$
        BEGIN
            IF EXISTS (
                SELECT 1 FROM information_schema.table_constraints
                WHERE constraint_name = 'audit_logs_user_id_fkey'
                  AND table_name = 'audit_logs'
            ) THEN
                ALTER TABLE audit_logs DROP CONSTRAINT audit_logs_user_id_fkey;
            END IF;
        END $$;
    """)
    op.execute("""
        ALTER TABLE audit_logs
            ADD CONSTRAINT audit_logs_user_id_fkey
            FOREIGN KEY (user_id) REFERENCES admin_users(id) ON DELETE SET NULL;
    """)

    # password_reset_tokens.user_id → CASCADE
    op.execute("""
        DO $$
        BEGIN
            IF EXISTS (
                SELECT 1 FROM information_schema.table_constraints
                WHERE constraint_name = 'password_reset_tokens_user_id_fkey'
                  AND table_name = 'password_reset_tokens'
            ) THEN
                ALTER TABLE password_reset_tokens DROP CONSTRAINT password_reset_tokens_user_id_fkey;
            END IF;
        END $$;
    """)
    op.execute("""
        ALTER TABLE password_reset_tokens
            ADD CONSTRAINT password_reset_tokens_user_id_fkey
            FOREIGN KEY (user_id) REFERENCES admin_users(id) ON DELETE CASCADE;
    """)

    # ==========================================================================
    # 3. admin_users.full_name — add server_default
    # ==========================================================================
    op.execute("""
        ALTER TABLE admin_users
            ALTER COLUMN full_name SET DEFAULT '';
    """)
    # Backfill any NULLs (shouldn't exist, but safety)
    op.execute("""
        UPDATE admin_users SET full_name = username WHERE full_name IS NULL OR full_name = '';
    """)


def downgrade() -> None:
    # Revert full_name default
    op.execute("ALTER TABLE admin_users ALTER COLUMN full_name DROP DEFAULT;")

    # Revert FK constraints to simple (no ON DELETE)
    op.execute("""
        ALTER TABLE password_reset_tokens DROP CONSTRAINT IF EXISTS password_reset_tokens_user_id_fkey;
        ALTER TABLE password_reset_tokens
            ADD CONSTRAINT password_reset_tokens_user_id_fkey
            FOREIGN KEY (user_id) REFERENCES admin_users(id);
    """)
    op.execute("""
        ALTER TABLE audit_logs DROP CONSTRAINT IF EXISTS audit_logs_user_id_fkey;
        ALTER TABLE audit_logs
            ADD CONSTRAINT audit_logs_user_id_fkey
            FOREIGN KEY (user_id) REFERENCES admin_users(id);
    """)
    op.execute("""
        ALTER TABLE auth_attempts DROP CONSTRAINT IF EXISTS auth_attempts_user_id_fkey;
        ALTER TABLE auth_attempts
            ADD CONSTRAINT auth_attempts_user_id_fkey
            FOREIGN KEY (user_id) REFERENCES admin_users(id);
    """)

    # Drop flow_stats tables
    op.execute("DROP TABLE IF EXISTS flow_stats_5min CASCADE;")
    op.execute("DROP TABLE IF EXISTS flow_stats_1min CASCADE;")
