# ============================================================
# CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-09-04] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Regress DeviceStatus traffic projection columns against 64-bit Rust bps values.
# REASON      : Values above PostgreSQL INTEGER capacity roll back the NAS-health transaction and leave telemetry stale.
# RISK        : A schema/model mismatch can recur after future telemetry changes.
# MITIGATION  : Require BIGINT ORM metadata; the paired Alembic migration widens existing database columns.
# TESTING     : Focused model metadata test and Alembic offline SQL rendering.
# APPROVAL    : Pending repository review.
# REF         : NAS-TRAFFIC-BIGINT-2026-09-04
# ============================================================

from app.domains.observability.models.monitoring_model import DeviceStatus
from sqlalchemy import BigInteger


def test_device_status_traffic_columns_use_bigint() -> None:
    """Rust i64 traffic rates must not overflow the persistence projection."""
    table = DeviceStatus.__table__

    assert isinstance(table.c.traffic_in_bps.type, BigInteger)
    assert isinstance(table.c.traffic_out_bps.type, BigInteger)
