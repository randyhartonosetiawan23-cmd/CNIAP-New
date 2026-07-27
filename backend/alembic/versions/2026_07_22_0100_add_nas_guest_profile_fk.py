# ============================================================
# CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-07-27] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Add a nullable guest RadiusProfile foreign key to NAS records.
# REASON      : Per-NAS guest policy requires an additive profile assignment without changing existing rows.
# RISK        : Migration ordering drift can block startup if the column was applied outside Alembic.
# MITIGATION  : Drop only the new index/column after confirming no per-NAS assignments exist.
# TESTING     : Alembic graph, upgrade SQL, existing-data compatibility, and rollback review required.
# APPROVAL    : Pending repository review.
# REF         : GUEST-POLICY-PER-NAS-2026-07-27
# ============================================================

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "2026_07_22_0100_add_nas_guest_profile_fk"
down_revision: str | None = "2026_07_17_0100_nas_daily_usage_ledger_v2"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _inspector() -> sa.Inspector | None:
    if op.get_context().as_sql:
        return None
    return sa.inspect(op.get_bind())


def upgrade() -> None:
    inspector = _inspector()
    column_names = (
        {column["name"] for column in inspector.get_columns("nas")}
        if inspector is not None
        else set()
    )
    if inspector is None or "guest_radius_profile_id" not in column_names:
        op.add_column(
            "nas",
            sa.Column("guest_radius_profile_id", sa.Integer(), nullable=True),
        )

    foreign_keys = inspector.get_foreign_keys("nas") if inspector is not None else []
    has_guest_profile_fk = any(
        foreign_key.get("constrained_columns") == ["guest_radius_profile_id"]
        for foreign_key in foreign_keys
    )
    if inspector is None or not has_guest_profile_fk:
        op.create_foreign_key(
            "fk_nas_guest_radius_profile_id_radius_profiles",
            "nas",
            "radius_profiles",
            ["guest_radius_profile_id"],
            ["id"],
            ondelete="SET NULL",
        )

    index_names = (
        {index["name"] for index in inspector.get_indexes("nas")}
        if inspector is not None
        else set()
    )
    if inspector is None or "ix_nas_guest_radius_profile_id" not in index_names:
        op.create_index(
            "ix_nas_guest_radius_profile_id",
            "nas",
            ["guest_radius_profile_id"],
        )

    op.execute(
        "COMMENT ON COLUMN nas.guest_radius_profile_id IS "
        "'Guest RadiusProfile FK (per-NAS mode). NULL = use global default.'",
    )


def downgrade() -> None:
    inspector = _inspector()
    index_names = (
        {index["name"] for index in inspector.get_indexes("nas")}
        if inspector is not None
        else {"ix_nas_guest_radius_profile_id"}
    )
    if "ix_nas_guest_radius_profile_id" in index_names:
        op.drop_index("ix_nas_guest_radius_profile_id", table_name="nas")

    if inspector is not None:
        for foreign_key in inspector.get_foreign_keys("nas"):
            if foreign_key.get("constrained_columns") == ["guest_radius_profile_id"]:
                op.drop_constraint(foreign_key["name"], "nas", type_="foreignkey")
                break
    else:
        op.drop_constraint(
            "fk_nas_guest_radius_profile_id_radius_profiles",
            "nas",
            type_="foreignkey",
        )

    column_names = (
        {column["name"] for column in inspector.get_columns("nas")}
        if inspector is not None
        else {"guest_radius_profile_id"}
    )
    if "guest_radius_profile_id" in column_names:
        op.drop_column("nas", "guest_radius_profile_id")
