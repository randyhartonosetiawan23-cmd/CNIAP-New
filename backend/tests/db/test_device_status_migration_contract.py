# [DATE: 2026-07-28] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Add reconstruction coverage for device_status telemetry columns.
# REASON  : Runtime models and Rust SQL referenced columns absent from the migration chain.
# IMPACT  : Alembic migration contract tests only.
# REF     : CNIAP-0155

from pathlib import Path


def test_device_status_telemetry_repair_migration_exists():
    versions = Path("alembic/versions")
    migration = versions / "2026_07_28_0100-repair_device_status_telemetry_columns.py"
    source = migration.read_text(encoding="utf-8")

    for column in ("latency_ms", "packet_loss", "availability_pct"):
        assert column in source
    assert "ADD COLUMN IF NOT EXISTS" in source
