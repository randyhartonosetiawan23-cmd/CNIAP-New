# [DATE: 2026-09-05] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Add the immutable NAS outage annotation persistence contract test.
# REASON  : Audit records cannot remain immutable if their parent FK cascades deletion.
# IMPACT  : Observability model and Alembic migration contract coverage.
# REF     : NAS-DETAIL-SLA-AUDIT-INTEGRITY-2026-09-05

# [DATE: 2026-09-21] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Cover rerunning the migration when its function and trigger exist.
# REASON  : Runtime schema drift had the target DDL without the Alembic stamp.
# IMPACT  : NAS outage annotation migration regression coverage.
# REF     : REMOTE-SOURCE-UPDATE-GATE-2026-09-20

"""Persistence contracts for the NAS outage audit ledger."""

from pathlib import Path

from app.domains.observability.models.nas_outage_model import NasOutageAnnotation


def test_outage_annotation_parent_fk_restricts_deletion() -> None:
    """Deleting an incident must not silently erase its audit annotations."""
    foreign_key = next(iter(NasOutageAnnotation.__table__.c.outage_id.foreign_keys))

    assert foreign_key.ondelete == "RESTRICT"


def test_annotation_migration_is_rerunnable_after_unstamped_ddl() -> None:
    """Migration DDL must tolerate its target function and trigger existing."""
    migration_path = (
        Path(__file__).parents[4]
        / "alembic"
        / "versions"
        / "2026_09_05_0100-enforce_nas_outage_annotation_immutability.py"
    )
    migration_source = migration_path.read_text(encoding="utf-8")

    assert "CREATE OR REPLACE FUNCTION {_FUNCTION_NAME}()" in migration_source
    assert (
        'f"DROP TRIGGER IF EXISTS {_TRIGGER_NAME} ON nas_outage_annotations"'
        in migration_source
    )
