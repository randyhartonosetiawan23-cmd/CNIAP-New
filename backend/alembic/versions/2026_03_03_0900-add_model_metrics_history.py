"""Add model_metrics_history table for ML model drift tracking.

Tracks F1/precision/recall/loss per model per training run over time.
This enables:
- Model drift detection (compare current vs baseline accuracy)
- Performance regression alerts
- Training history visualization in the UI (/ai/models/status)

Revision ID: add_model_metrics_history
Revises: stabilize_db_fk_flow
Create Date: 2026-03-03 09:00:00.000000
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "add_model_metrics_history"
down_revision: Union[str, None] = "stabilize_db_fk_flow"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # ==========================================================================
    # 1. model_metrics_history — time-series metrics per model per training run
    # ==========================================================================
    op.execute("""
        CREATE TABLE IF NOT EXISTS model_metrics_history (
            id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
            recorded_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),

            -- Model identity
            model_name      VARCHAR(128) NOT NULL,
            model_version   VARCHAR(64)  NOT NULL,
            tier            SMALLINT     NOT NULL DEFAULT 2,
            -- 2 = IsolationForest/LOF, 3 = LSTM/Autoencoder

            -- Core performance metrics (nullable — not all models produce all metrics)
            f1_score        DOUBLE PRECISION,
            precision_score DOUBLE PRECISION,
            recall_score    DOUBLE PRECISION,
            accuracy        DOUBLE PRECISION,
            auc_roc         DOUBLE PRECISION,

            -- Regression/forecasting metrics
            loss_train      DOUBLE PRECISION,
            loss_val        DOUBLE PRECISION,
            mae             DOUBLE PRECISION,  -- Mean Absolute Error
            rmse            DOUBLE PRECISION,  -- Root Mean Squared Error

            -- Training context
            samples_used    INTEGER,
            training_secs   DOUBLE PRECISION,
            epochs          INTEGER,
            notes           TEXT,

            -- Link to training job (optional — analytics_training_jobs.id)
            training_job_id UUID
        );
    """)

    # Index for time-series queries (newest first per model)
    op.execute("""
        CREATE INDEX IF NOT EXISTS ix_model_metrics_model_time
        ON model_metrics_history (model_name, recorded_at DESC);
    """)

    # Index for UI queries (show latest N runs for each tier)
    op.execute("""
        CREATE INDEX IF NOT EXISTS ix_model_metrics_tier_time
        ON model_metrics_history (tier, recorded_at DESC);
    """)

    # Optional: Make it a TimescaleDB hypertable if extension is available.
    # This enables automatic time-based partitioning for large histories.
    # Note: requires recorded_at in the PK for native partitioning; we use
    # chunk_time_interval only and handle the PK constraint gracefully.
    op.execute("""
        DO $$
        BEGIN
            IF EXISTS (
                SELECT 1 FROM pg_extension WHERE extname = 'timescaledb'
            ) THEN
                BEGIN
                    PERFORM create_hypertable(
                        'model_metrics_history',
                        'recorded_at',
                        if_not_exists => TRUE,
                        migrate_data => TRUE
                    );
                EXCEPTION
                    WHEN OTHERS THEN
                        RAISE NOTICE 'TimescaleDB hypertable skipped (PK constraint): %', SQLERRM;
                END;
            END IF;
        END $$;
    """)


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS model_metrics_history;")
