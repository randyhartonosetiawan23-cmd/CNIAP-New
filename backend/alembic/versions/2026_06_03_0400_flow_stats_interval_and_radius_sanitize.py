"""Canonicalize flow chunk intervals and sanitize RADIUS post-auth secrets.

Revision ID: 2026_06_03_0400_flow_stats_interval_and_radius_sanitize
Revises: 2026_06_03_0300_nas_monitor_query_indexes
Create Date: 2026-06-03 04:00:00.000000

[2026-06-03] Codex
CHANGE  : Align flow_stats chunk intervals to 1 day and sanitize
          radpostauth.pass values in existing data.
REASON  : The runtime had drifted chunk intervals back to 1 minute and 5
          minutes, which caused high chunk counts and small-chunk churn.
          radpostauth.pass must not retain plaintext credentials in audit
          history.
IMPACT  : TimescaleDB flow_stats hypertables and FreeRADIUS post-auth logs.
REF     : CNIAP-RECOVERY-PLAN, ZERO-TRUST-HARDENING
"""
from __future__ import annotations

from typing import Sequence, Union

from alembic import op


revision: str = "2026_06_03_0400_flow_stats_interval_and_radius_sanitize"
down_revision: Union[str, None] = "2026_06_03_0300_nas_monitor_query_indexes"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # [2026-06-03] Codex
    # CHANGE  : Canonicalize future chunk creation for both flow hypertables.
    # REASON  : The runtime must stop creating 1-minute and 5-minute chunks,
    #           which explode chunk count and increase compression/retention churn.
    # IMPACT  : flow_stats_1min and flow_stats_5min write paths.
    # REF     : DATABASE-CONNECTION-POOL-OPTIMIZATION
    op.execute(
        "SELECT set_chunk_time_interval('flow_stats_1min', INTERVAL '1 day');"
    )
    op.execute(
        "SELECT set_chunk_time_interval('flow_stats_5min', INTERVAL '1 day');"
    )

    # [2026-06-03] Codex
    # CHANGE  : Sanitize legacy post-auth rows so plaintext passwords are not
    #           retained in audit history.
    # REASON  : FreeRADIUS post-auth logging previously stored the presented
    #           credential in radpostauth.pass.
    # IMPACT  : Existing radpostauth rows become non-sensitive; forward writes
    #           are already NULL via queries.conf.
    # REF     : ZERO-TRUST-HARDENING
    op.execute("UPDATE radpostauth SET pass = NULL WHERE pass IS NOT NULL;")


def downgrade() -> None:
    # [2026-06-03] Codex
    # CHANGE  : Restore the prior chunk intervals for rollback only.
    # REASON  : Keep downgrade path available for staging rollback drills.
    # IMPACT  : Future chunk creation returns to the older cadence; sanitized
    #           radpostauth.pass values remain NULL because restoring plaintext
    #           is not safe or reversible.
    # REF     : CNIAP-RECOVERY-PLAN
    op.execute(
        "SELECT set_chunk_time_interval('flow_stats_1min', INTERVAL '1 minute');"
    )
    op.execute(
        "SELECT set_chunk_time_interval('flow_stats_5min', INTERVAL '5 minutes');"
    )
