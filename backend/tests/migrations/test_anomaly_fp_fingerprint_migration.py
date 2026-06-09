# ==============================================================================
# Tests: Alembic Migration — anomaly_fp_fingerprint_and_feedback_table
# ==============================================================================
# Revision ID : 2026_06_10_add_anomaly_fp_fingerprint
# Migration   : backend/alembic/versions/
#               2026_06_10_1000-add_anomaly_fp_fingerprint_and_feedback_table.py
#
# Requirements: 10.3 (fingerprint dedup column), 14.1 (is_false_positive +
#               anomaly_feedback table for operator feedback loop)
#
# Strategy: Call upgrade() / downgrade() directly with alembic.op patched via
# unittest.mock.patch.  This avoids the need for a live PostgreSQL connection
# while verifying every DDL call made by the migration module.
# ==============================================================================

from __future__ import annotations

import importlib
import sys
from unittest import mock
from unittest.mock import MagicMock, call, patch

import pytest

# ---------------------------------------------------------------------------
# Helpers — load the migration module independently of alembic's runner
# ---------------------------------------------------------------------------

_MIGRATION_MODULE = (
    "alembic.versions.2026_06_10_1000-add_anomaly_fp_fingerprint_and_feedback_table"
)
_MIGRATION_PATH = (
    "2026_06_10_1000-add_anomaly_fp_fingerprint_and_feedback_table"
)


def _import_migration():
    """Import the migration module by file path, bypassing alembic's env setup.

    The filename contains hyphens, so we cannot use a regular dotted import.
    We load it as a spec-based module instead.
    """
    import importlib.util
    from pathlib import Path

    versions_dir = (
        Path(__file__).resolve().parents[2] / "alembic" / "versions"
    )
    migration_file = (
        versions_dir
        / "2026_06_10_1000-add_anomaly_fp_fingerprint_and_feedback_table.py"
    )
    if not migration_file.exists():
        pytest.fail(f"Migration file not found: {migration_file}")

    spec = importlib.util.spec_from_file_location(
        "migration_anomaly_fp_fingerprint",
        str(migration_file),
    )
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


# ==============================================================================
# Tests for upgrade()
# ==============================================================================


class TestUpgradeMigration:
    """Verify that upgrade() applies the expected DDL operations.

    Validates: Requirements 10.3, 14.1
    """

    def test_upgrade_adds_is_false_positive_column(self):
        """upgrade() adds an is_false_positive Boolean column to anomaly_events."""
        migration = _import_migration()

        with patch.object(migration, "op") as mock_op:
            mock_op.f = mock.Mock(side_effect=lambda x: x)
            migration.upgrade()

        # Collect all add_column calls
        add_column_calls = mock_op.add_column.call_args_list
        assert len(add_column_calls) >= 2, (
            "upgrade() must call op.add_column at least twice "
            "(is_false_positive + fingerprint)"
        )

        # First add_column must target anomaly_events with is_false_positive
        first_table, first_col = (
            add_column_calls[0].args[0],
            add_column_calls[0].args[1],
        )
        assert first_table == "anomaly_events", (
            "First add_column must target 'anomaly_events'"
        )
        assert first_col.name == "is_false_positive", (
            "First column added must be 'is_false_positive'"
        )
        # Should be non-nullable with a server default of 'false'
        assert first_col.server_default is not None, (
            "is_false_positive must have a server_default"
        )

    def test_upgrade_adds_fingerprint_column(self):
        """upgrade() adds a nullable fingerprint String column to anomaly_events."""
        migration = _import_migration()

        with patch.object(migration, "op") as mock_op:
            mock_op.f = mock.Mock(side_effect=lambda x: x)
            migration.upgrade()

        add_column_calls = mock_op.add_column.call_args_list
        second_table, second_col = (
            add_column_calls[1].args[0],
            add_column_calls[1].args[1],
        )
        assert second_table == "anomaly_events", (
            "Second add_column must target 'anomaly_events'"
        )
        assert second_col.name == "fingerprint", (
            "Second column added must be 'fingerprint'"
        )
        assert second_col.nullable is True, "fingerprint column must be nullable"

    def test_upgrade_creates_index_on_is_false_positive(self):
        """upgrade() creates ix_anomaly_events_is_false_positive index."""
        migration = _import_migration()

        with patch.object(migration, "op") as mock_op:
            mock_op.f = mock.Mock(side_effect=lambda x: x)
            migration.upgrade()

        create_index_calls = mock_op.create_index.call_args_list
        index_names = [c.args[0] for c in create_index_calls]
        assert "ix_anomaly_events_is_false_positive" in index_names, (
            "upgrade() must create index ix_anomaly_events_is_false_positive"
        )

    def test_upgrade_creates_index_on_fingerprint(self):
        """upgrade() creates ix_anomaly_events_fingerprint index."""
        migration = _import_migration()

        with patch.object(migration, "op") as mock_op:
            mock_op.f = mock.Mock(side_effect=lambda x: x)
            migration.upgrade()

        create_index_calls = mock_op.create_index.call_args_list
        index_names = [c.args[0] for c in create_index_calls]
        assert "ix_anomaly_events_fingerprint" in index_names, (
            "upgrade() must create index ix_anomaly_events_fingerprint"
        )

    def test_upgrade_creates_anomaly_feedback_table(self):
        """upgrade() creates the anomaly_feedback table."""
        migration = _import_migration()

        with patch.object(migration, "op") as mock_op:
            mock_op.f = mock.Mock(side_effect=lambda x: x)
            migration.upgrade()

        mock_op.create_table.assert_called_once()
        table_name = mock_op.create_table.call_args.args[0]
        assert table_name == "anomaly_feedback", (
            "upgrade() must create the 'anomaly_feedback' table"
        )

    def test_upgrade_anomaly_feedback_has_expected_columns(self):
        """The anomaly_feedback table is created with the required columns."""
        import sqlalchemy as sa

        migration = _import_migration()

        with patch.object(migration, "op") as mock_op:
            mock_op.f = mock.Mock(side_effect=lambda x: x)
            migration.upgrade()

        create_table_args = mock_op.create_table.call_args
        # Positional args after the table name are Column objects
        columns = {
            arg.name: arg
            for arg in create_table_args.args[1:]
            if hasattr(arg, "name")
        }
        required_columns = {
            "id", "source_ip", "false_positive_count", "allow_listed", "updated_at"
        }
        missing = required_columns - set(columns.keys())
        assert not missing, (
            f"anomaly_feedback table is missing columns: {missing}"
        )

    def test_upgrade_creates_source_ip_unique_index(self):
        """upgrade() creates a unique index on anomaly_feedback.source_ip."""
        migration = _import_migration()

        with patch.object(migration, "op") as mock_op:
            mock_op.f = mock.Mock(side_effect=lambda x: x)
            migration.upgrade()

        create_index_calls = mock_op.create_index.call_args_list
        source_ip_indexes = [
            c for c in create_index_calls
            if "source_ip" in str(c)
        ]
        assert source_ip_indexes, (
            "upgrade() must create an index on anomaly_feedback.source_ip"
        )
        # The source_ip index must be unique
        unique_index = source_ip_indexes[0]
        assert unique_index.kwargs.get("unique") is True, (
            "ix_anomaly_feedback_source_ip must be unique=True"
        )

    def test_upgrade_creates_allow_listed_index(self):
        """upgrade() creates a non-unique index on anomaly_feedback.allow_listed."""
        migration = _import_migration()

        with patch.object(migration, "op") as mock_op:
            mock_op.f = mock.Mock(side_effect=lambda x: x)
            migration.upgrade()

        create_index_calls = mock_op.create_index.call_args_list
        index_names = [c.args[0] for c in create_index_calls]
        assert "ix_anomaly_feedback_allow_listed" in index_names, (
            "upgrade() must create index ix_anomaly_feedback_allow_listed"
        )

    # ------------------------------------------------------------------
    # Combined smoke test  (mirrors the task requirement directly)
    # ------------------------------------------------------------------

    def test_upgrade_adds_columns_and_table(self):
        """Smoke test: upgrade() adds is_false_positive, fingerprint (with
        indexes) to anomaly_events AND creates the anomaly_feedback table.

        Validates: Requirements 10.3, 14.1
        """
        migration = _import_migration()

        with patch.object(migration, "op") as mock_op:
            mock_op.f = mock.Mock(side_effect=lambda x: x)
            migration.upgrade()

        # --- columns ---
        add_column_calls = mock_op.add_column.call_args_list
        added_cols = {c.args[1].name: c.args[0] for c in add_column_calls}
        assert "is_false_positive" in added_cols, (
            "upgrade() must add 'is_false_positive' to anomaly_events"
        )
        assert "fingerprint" in added_cols, (
            "upgrade() must add 'fingerprint' to anomaly_events"
        )
        assert added_cols["is_false_positive"] == "anomaly_events"
        assert added_cols["fingerprint"] == "anomaly_events"

        # --- indexes ---
        create_index_calls = mock_op.create_index.call_args_list
        index_names = [c.args[0] for c in create_index_calls]
        assert "ix_anomaly_events_is_false_positive" in index_names
        assert "ix_anomaly_events_fingerprint" in index_names

        # --- table ---
        mock_op.create_table.assert_called_once()
        assert mock_op.create_table.call_args.args[0] == "anomaly_feedback"


# ==============================================================================
# Tests for downgrade()
# ==============================================================================


class TestDowngradeMigration:
    """Verify that downgrade() reverses every change made by upgrade().

    Validates: Requirements 10.3, 14.1
    """

    def test_downgrade_drops_anomaly_feedback_table(self):
        """downgrade() drops the anomaly_feedback table."""
        migration = _import_migration()

        with patch.object(migration, "op") as mock_op:
            mock_op.f = mock.Mock(side_effect=lambda x: x)
            migration.downgrade()

        mock_op.drop_table.assert_called_once_with("anomaly_feedback")

    def test_downgrade_drops_fingerprint_column(self):
        """downgrade() removes the fingerprint column from anomaly_events."""
        migration = _import_migration()

        with patch.object(migration, "op") as mock_op:
            mock_op.f = mock.Mock(side_effect=lambda x: x)
            migration.downgrade()

        drop_column_calls = mock_op.drop_column.call_args_list
        dropped = {c.args[1]: c.args[0] for c in drop_column_calls}
        assert "fingerprint" in dropped, (
            "downgrade() must remove 'fingerprint' from anomaly_events"
        )
        assert dropped["fingerprint"] == "anomaly_events"

    def test_downgrade_drops_is_false_positive_column(self):
        """downgrade() removes the is_false_positive column from anomaly_events."""
        migration = _import_migration()

        with patch.object(migration, "op") as mock_op:
            mock_op.f = mock.Mock(side_effect=lambda x: x)
            migration.downgrade()

        drop_column_calls = mock_op.drop_column.call_args_list
        dropped = {c.args[1]: c.args[0] for c in drop_column_calls}
        assert "is_false_positive" in dropped, (
            "downgrade() must remove 'is_false_positive' from anomaly_events"
        )
        assert dropped["is_false_positive"] == "anomaly_events"

    def test_downgrade_drops_anomaly_events_indexes(self):
        """downgrade() drops ix_anomaly_events_is_false_positive and
        ix_anomaly_events_fingerprint indexes.
        """
        migration = _import_migration()

        with patch.object(migration, "op") as mock_op:
            mock_op.f = mock.Mock(side_effect=lambda x: x)
            migration.downgrade()

        drop_index_calls = mock_op.drop_index.call_args_list
        dropped_indexes = [c.args[0] for c in drop_index_calls]
        assert "ix_anomaly_events_fingerprint" in dropped_indexes, (
            "downgrade() must drop ix_anomaly_events_fingerprint"
        )
        assert "ix_anomaly_events_is_false_positive" in dropped_indexes, (
            "downgrade() must drop ix_anomaly_events_is_false_positive"
        )

    def test_downgrade_drops_anomaly_feedback_indexes(self):
        """downgrade() drops ix_anomaly_feedback_source_ip and
        ix_anomaly_feedback_allow_listed before dropping the table.
        """
        migration = _import_migration()

        with patch.object(migration, "op") as mock_op:
            mock_op.f = mock.Mock(side_effect=lambda x: x)
            migration.downgrade()

        drop_index_calls = mock_op.drop_index.call_args_list
        dropped_indexes = [c.args[0] for c in drop_index_calls]
        assert "ix_anomaly_feedback_allow_listed" in dropped_indexes, (
            "downgrade() must drop ix_anomaly_feedback_allow_listed"
        )
        assert "ix_anomaly_feedback_source_ip" in dropped_indexes, (
            "downgrade() must drop ix_anomaly_feedback_source_ip"
        )

    # ------------------------------------------------------------------
    # Combined smoke test  (mirrors the task requirement directly)
    # ------------------------------------------------------------------

    def test_downgrade_removes_columns_and_table(self):
        """Smoke test: downgrade() removes is_false_positive, fingerprint
        (with indexes) from anomaly_events AND drops the anomaly_feedback table.

        Validates: Requirements 10.3, 14.1
        """
        migration = _import_migration()

        with patch.object(migration, "op") as mock_op:
            mock_op.f = mock.Mock(side_effect=lambda x: x)
            migration.downgrade()

        # --- columns removed ---
        drop_column_calls = mock_op.drop_column.call_args_list
        dropped = {c.args[1]: c.args[0] for c in drop_column_calls}
        assert "fingerprint" in dropped
        assert "is_false_positive" in dropped
        assert dropped["fingerprint"] == "anomaly_events"
        assert dropped["is_false_positive"] == "anomaly_events"

        # --- anomaly_events indexes removed ---
        drop_index_calls = mock_op.drop_index.call_args_list
        dropped_indexes = [c.args[0] for c in drop_index_calls]
        assert "ix_anomaly_events_fingerprint" in dropped_indexes
        assert "ix_anomaly_events_is_false_positive" in dropped_indexes

        # --- anomaly_feedback table and its indexes removed ---
        assert "ix_anomaly_feedback_allow_listed" in dropped_indexes
        assert "ix_anomaly_feedback_source_ip" in dropped_indexes
        mock_op.drop_table.assert_called_once_with("anomaly_feedback")


# ==============================================================================
# Revision metadata test
# ==============================================================================


class TestMigrationMetadata:
    """Sanity-check the migration's revision identifiers."""

    def test_revision_id(self):
        """The migration has the expected revision ID."""
        migration = _import_migration()
        assert migration.revision == "2026_06_10_add_anomaly_fp_fingerprint"

    def test_down_revision(self):
        """The migration chains correctly from the previous revision."""
        migration = _import_migration()
        assert migration.down_revision == "2026_06_06_flow_stats_hourly_aggregate"
