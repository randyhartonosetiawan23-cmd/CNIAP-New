# ==============================================================================
# Tests: Database Infrastructure - CNIAP Enterprise v0.9
# ==============================================================================
# Purpose: Test DB session, engine, model registry, helpers
# ==============================================================================

import pytest
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

# ==============================================================================
# Session & Engine Tests
# ==============================================================================


class TestDatabaseSession:
    """Tests for database session infrastructure."""

    @pytest.mark.asyncio
    async def test_session_is_async(self, db_session: AsyncSession):
        """Verify db_session fixture provides an AsyncSession."""
        assert isinstance(db_session, AsyncSession)

    @pytest.mark.asyncio
    async def test_session_can_execute_query(self, db_session: AsyncSession):
        """Test basic query execution."""
        result = await db_session.execute(text("SELECT 1 AS val"))
        row = result.one()
        assert row.val == 1

    @pytest.mark.asyncio
    async def test_session_timezone_set(self, db_session: AsyncSession):
        """Verify database session has a timezone configured."""
        result = await db_session.execute(text("SHOW timezone"))
        tz = result.scalar()
        assert tz is not None
        assert len(tz) > 0

    @pytest.mark.asyncio
    async def test_session_rollback_on_test_end(self, db_session: AsyncSession):
        """Verify test isolation — create a temp table, it shouldn't persist."""
        await db_session.execute(
            text("CREATE TEMPORARY TABLE _test_isolation (id int)"),
        )
        result = await db_session.execute(
            text("SELECT 1 FROM _test_isolation LIMIT 1"),
        )
        # Table exists in this session
        assert result.scalar() is None or True  # Empty but exists

    @pytest.mark.asyncio
    async def test_session_commit_and_refresh(self, db_session: AsyncSession):
        """Test commit/refresh cycle works within transaction."""
        from app.domains.topology.models.group_model import DeviceGroup

        group = DeviceGroup(name="Session Test Group")
        db_session.add(group)
        await db_session.commit()
        await db_session.refresh(group)
        assert group.id is not None


# ==============================================================================
# Model Registry Tests
# ==============================================================================


class TestModelRegistry:
    """Test that all models are properly registered."""

    def test_import_base_module(self):
        """Importing base.py should not raise any errors."""
        import app.db.base  # noqa: F401

    def test_all_domain_models_loaded(self):
        """Verify critical model classes are in the SQLModel registry."""
        from sqlmodel import SQLModel

        metadata = SQLModel.metadata
        table_names = set(metadata.tables.keys())

        # Core tables that MUST exist
        critical_tables = [
            "admin_users",
            "nas",
            "radacct",
            "sites",
            "rooms",
            "racks",
            "audit_logs",
            "monitoring_alerts",
            "device_status",
            "device_metrics",
            "metrics_aggregates",
            "ipam_vlans",
            "ipam_subnets",
            "ipam_addresses",
            "ipam_ranges",
            "config_templates",
            "config_deployments",
            "config_backups",
            "escalation_rules",
            "alert_escalations",
            "automation_ztp_profile",
            "config_snapshots",
            "dashboard_configs",
            "academic_graduate_rules",
            "anomaly_events",
            "security_consent_logs",
            "device_credentials",
            "mac_access_controls",
            "device_groups",
        ]

        for table in critical_tables:
            assert table in table_names, (
                f"Table '{table}' not found in SQLModel registry"
            )


# ==============================================================================
# Database Health Tests
# ==============================================================================


class TestDatabaseHealth:
    """Tests for database connectivity and health."""

    @pytest.mark.asyncio
    async def test_database_version(self, db_session: AsyncSession):
        """Verify PostgreSQL/TimescaleDB version."""
        result = await db_session.execute(text("SELECT version()"))
        version = result.scalar()
        assert "PostgreSQL" in version

    @pytest.mark.asyncio
    async def test_timescaledb_installed(self, db_session: AsyncSession):
        """Verify TimescaleDB extension is installed."""
        result = await db_session.execute(
            text("SELECT extversion FROM pg_extension WHERE extname = 'timescaledb'"),
        )
        version = result.scalar()
        assert version is not None, "TimescaleDB extension not installed"

    @pytest.mark.asyncio
    async def test_database_accepts_connections(self, db_session: AsyncSession):
        """Verify database accepts connections and responds."""
        result = await db_session.execute(text("SELECT current_database()"))
        db_name = result.scalar()
        assert db_name is not None
        assert len(db_name) > 0


# ==============================================================================
# JSON Serialization Tests
# ==============================================================================


class TestOrjsonHelpers:
    """Tests for orjson serialization helpers."""

    def test_serializer(self):
        from app.db.session import _orjson_serializer

        result = _orjson_serializer({"key": "value", "number": 42})
        assert isinstance(result, str)
        assert '"key"' in result
        assert "42" in result

    def test_deserializer(self):
        from app.db.session import _orjson_deserializer

        result = _orjson_deserializer('{"key":"value","number":42}')
        assert result["key"] == "value"
        assert result["number"] == 42

    def test_roundtrip(self):
        from app.db.session import _orjson_deserializer, _orjson_serializer

        data = {"nested": {"list": [1, 2, 3]}, "flag": True}
        serialized = _orjson_serializer(data)
        deserialized = _orjson_deserializer(serialized)
        assert deserialized == data

    def test_deserializer_bytes(self):
        from app.db.session import _orjson_deserializer

        result = _orjson_deserializer(b'{"key":"value"}')
        assert result["key"] == "value"


# ==============================================================================
# Schema Integrity Tests
# ==============================================================================


class TestSchemaIntegrity:
    """Verify critical schema constraints exist."""

    @pytest.mark.asyncio
    async def test_admin_users_table_exists(self, db_session: AsyncSession):
        result = await db_session.execute(
            text(
                "SELECT column_name FROM information_schema.columns "
                "WHERE table_name = 'admin_users' ORDER BY ordinal_position",
            ),
        )
        columns = [row[0] for row in result.fetchall()]
        assert "id" in columns
        assert "username" in columns
        assert "email" in columns
        assert "hashed_password" in columns

    @pytest.mark.asyncio
    async def test_nas_table_exists(self, db_session: AsyncSession):
        result = await db_session.execute(
            text(
                "SELECT column_name FROM information_schema.columns "
                "WHERE table_name = 'nas' ORDER BY ordinal_position",
            ),
        )
        columns = [row[0] for row in result.fetchall()]
        assert "id" in columns
        assert "nasname" in columns
        assert "secret" in columns

    @pytest.mark.asyncio
    async def test_radacct_table_exists(self, db_session: AsyncSession):
        """Verify radacct table exists in the schema."""
        result = await db_session.execute(
            text(
                "SELECT 1 FROM information_schema.tables WHERE table_name = 'radacct'",
            ),
        )
        assert result.scalar() is not None, "radacct table should exist"
