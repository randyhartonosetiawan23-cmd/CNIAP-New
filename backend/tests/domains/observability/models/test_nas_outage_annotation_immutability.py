# [DATE: 2026-09-05] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Add the immutable NAS outage annotation persistence contract test.
# REASON  : Audit records cannot remain immutable if their parent FK cascades deletion.
# IMPACT  : Observability model and Alembic migration contract coverage.
# REF     : NAS-DETAIL-SLA-AUDIT-INTEGRITY-2026-09-05

"""Persistence contracts for the NAS outage audit ledger."""

from app.domains.observability.models.nas_outage_model import NasOutageAnnotation


def test_outage_annotation_parent_fk_restricts_deletion() -> None:
    """Deleting an incident must not silently erase its audit annotations."""
    foreign_key = next(iter(NasOutageAnnotation.__table__.c.outage_id.foreign_keys))

    assert foreign_key.ondelete == "RESTRICT"
