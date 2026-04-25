# ==============================================================================
# Tests: Automation Models - CNIAP Enterprise v0.9
# ==============================================================================
# Purpose: Test ConfigTemplate, ConfigTemplateVersion, ConfigDeployment,
#          ConfigBackup enums, CRUD, sanitization logic
# ==============================================================================

from datetime import datetime
from typing import TYPE_CHECKING

import pytest
import pytest_asyncio
from app.domains.automation.models.automation_model import (
    SENSITIVE_KEYS,
    SENSITIVE_PATTERN,
    ConfigBackup,
    ConfigDeployment,
    ConfigJobStatus,
    ConfigTemplate,
    NasVendor,
    TemplateStatus,
)
from app.domains.radius.models import Nas, NasType
from sqlmodel import select

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

# ==============================================================================
# Enum Tests
# ==============================================================================


class TestAutomationEnums:
    """Tests for automation enums."""

    def test_config_job_status_values(self):
        assert ConfigJobStatus.PENDING == "pending"
        assert ConfigJobStatus.RUNNING == "running"
        assert ConfigJobStatus.SUCCESS == "success"
        assert ConfigJobStatus.FAILED == "failed"
        assert ConfigJobStatus.ROLLED_BACK == "rolled_back"
        assert len(ConfigJobStatus) == 8

    def test_template_status_values(self):
        assert TemplateStatus.DRAFT == "draft"
        assert TemplateStatus.PENDING_REVIEW == "review"
        assert TemplateStatus.APPROVED == "approved"
        assert TemplateStatus.DEPRECATED == "deprecated"
        assert len(TemplateStatus) == 4

    def test_nas_vendor_values(self):
        assert NasVendor.MIKROTIK == "mikrotik"
        assert NasVendor.CISCO_IOS == "cisco_ios"
        assert NasVendor.GENERIC == "generic"
        assert len(NasVendor) >= 10


# ==============================================================================
# Security Constants Tests
# ==============================================================================


class TestSecurityConstants:
    """Tests for security constants and regex."""

    def test_sensitive_keys_exist(self):
        assert "password" in SENSITIVE_KEYS
        assert "secret" in SENSITIVE_KEYS
        assert "token" in SENSITIVE_KEYS
        assert "community" in SENSITIVE_KEYS

    def test_sensitive_pattern_matches_password(self):
        text = "password mySecret123"
        match = SENSITIVE_PATTERN.search(text)
        assert match is not None
        assert match.group(3) == "mySecret123"

    def test_sensitive_pattern_matches_secret_equals(self):
        text = "secret=hidden_value"
        match = SENSITIVE_PATTERN.search(text)
        assert match is not None

    def test_sensitive_pattern_matches_community(self):
        text = "community public"
        match = SENSITIVE_PATTERN.search(text)
        assert match is not None

    def test_sensitive_pattern_case_insensitive(self):
        text = "PASSWORD admin123"
        match = SENSITIVE_PATTERN.search(text)
        assert match is not None


# ==============================================================================
# ConfigTemplate Instantiation Tests
# ==============================================================================


class TestConfigTemplateInstantiation:
    """Tests for ConfigTemplate model instantiation."""

    def test_defaults(self):
        tpl = ConfigTemplate(
            name="VLAN Config",
            slug="vlan-config",
            content="interface vlan {{ vlan_id }}",
        )
        assert tpl.vendor == NasVendor.GENERIC
        assert tpl.version == 1
        assert tpl.status == TemplateStatus.DRAFT
        assert tpl.variables_schema == {}
        assert tpl.tags == []
        assert tpl.is_deleted is False
        assert tpl.lock_version == 1

    def test_repr(self):
        tpl = ConfigTemplate(
            name="Test",
            slug="test",
            content="test",
            vendor=NasVendor.MIKROTIK,
            status=TemplateStatus.APPROVED,
            version=3,
        )
        r = repr(tpl)
        assert "Test" in r
        assert "mikrotik" in r
        assert "approved" in r


# ==============================================================================
# ConfigDeployment Sanitization Tests
# ==============================================================================


class TestConfigDeploymentSanitization:
    """Tests for ConfigDeployment secret sanitization."""

    def test_sanitize_json_passwords(self):
        deploy = ConfigDeployment(
            job_uid="test-uid-1",
            target_nas_id=1,
            executed_by="admin",
            input_vars={
                "hostname": "switch-01",
                "password": "SuperSecret123",
                "community": "public",
            },
        )
        deploy.sanitize_secrets()
        assert deploy.input_vars["hostname"] == "switch-01"
        assert deploy.input_vars["password"] == "********"
        assert deploy.input_vars["community"] == "********"

    def test_sanitize_nested_json(self):
        deploy = ConfigDeployment(
            job_uid="test-uid-2",
            target_nas_id=1,
            executed_by="admin",
            input_vars={
                "device": {
                    "name": "router-01",
                    "auth": "secret_token",
                },
            },
        )
        deploy.sanitize_secrets()
        assert deploy.input_vars["device"]["name"] == "router-01"
        assert deploy.input_vars["device"]["auth"] == "********"

    def test_sanitize_execution_log(self):
        deploy = ConfigDeployment(
            job_uid="test-uid-3",
            target_nas_id=1,
            executed_by="admin",
            execution_log="Config applied: password admin123\ncommunity public\nOK",
        )
        deploy.sanitize_secrets()
        assert "admin123" not in deploy.execution_log
        assert "********" in deploy.execution_log

    def test_sanitize_empty_input(self):
        deploy = ConfigDeployment(
            job_uid="test-uid-4",
            target_nas_id=1,
            executed_by="admin",
            input_vars={},
            execution_log=None,
        )
        deploy.sanitize_secrets()
        assert deploy.input_vars == {}

    def test_redact_data_static(self):
        result = ConfigDeployment._redact_data(
            data={
                "user": "admin",
                "password": "secret",
                "items": [{"token": "abc"}],
            },
        )
        assert result["user"] == "admin"
        assert result["password"] == "********"
        assert result["items"][0]["token"] == "********"

    def test_redact_data_primitives(self):
        assert ConfigDeployment._redact_data(data="hello") == "hello"
        assert ConfigDeployment._redact_data(data=42) == 42
        assert ConfigDeployment._redact_data(data=None) is None
        assert ConfigDeployment._redact_data(data=True) is True

    def test_repr(self):
        deploy = ConfigDeployment(
            job_uid="uid-1",
            target_nas_id=1,
            executed_by="admin",
            status=ConfigJobStatus.SUCCESS,
        )
        r = repr(deploy)
        assert "uid-1" in r
        assert "success" in r


# ==============================================================================
# CRUD Tests (DB Integration)
# ==============================================================================


@pytest_asyncio.fixture
async def sample_nas(db_session: AsyncSession) -> Nas:
    nas = Nas(
        nasname="10.0.0.1",
        shortname="test-nas-auto",
        type_=NasType.MIKROTIK,
        secret="testing123",
    )
    db_session.add(nas)
    await db_session.commit()
    await db_session.refresh(nas)
    return nas


class TestConfigTemplateCRUD:
    """Database integration tests for ConfigTemplate."""

    @pytest.mark.asyncio
    async def test_create_template(self, db_session: AsyncSession):
        tpl = ConfigTemplate(
            name="VLAN Setup",
            slug="vlan-setup",
            content="interface vlan {{ vlan_id }}\n ip address {{ ip }}",
            vendor=NasVendor.CISCO_IOS,
            variables_schema={"vlan_id": {"type": "integer"}, "ip": {"type": "string"}},
        )
        db_session.add(tpl)
        await db_session.commit()
        await db_session.refresh(tpl)

        assert tpl.id is not None
        assert tpl.created_at is not None

    @pytest.mark.asyncio
    async def test_query_by_vendor(self, db_session: AsyncSession):
        import uuid as _uuid

        for v in [NasVendor.MIKROTIK, NasVendor.CISCO_IOS, NasVendor.MIKROTIK]:
            uid = _uuid.uuid4().hex[:8]
            db_session.add(
                ConfigTemplate(
                    name=f"tpl-{v}-{uid}",
                    slug=f"tpl-{v}-{uid}",
                    content="test",
                    vendor=v,
                ),
            )
        await db_session.commit()

        stmt = select(ConfigTemplate).where(ConfigTemplate.vendor == NasVendor.MIKROTIK)
        result = await db_session.execute(stmt)
        found = result.scalars().all()
        assert len(found) == 2

    @pytest.mark.asyncio
    async def test_soft_delete(self, db_session: AsyncSession):
        tpl = ConfigTemplate(name="Deletable", slug="deletable", content="x")
        db_session.add(tpl)
        await db_session.commit()

        tpl.is_deleted = True
        await db_session.commit()
        await db_session.refresh(tpl)
        assert tpl.is_deleted is True


class TestConfigDeploymentCRUD:
    """Database integration tests for ConfigDeployment."""

    @pytest.mark.asyncio
    async def test_create_deployment(self, db_session: AsyncSession, sample_nas: Nas):
        tpl = ConfigTemplate(name="Deploy TPL", slug="deploy-tpl", content="test")
        db_session.add(tpl)
        await db_session.commit()
        await db_session.refresh(tpl)

        deploy = ConfigDeployment(
            job_uid="job-001",
            template_id=tpl.id,
            target_nas_id=sample_nas.id,
            executed_by="admin",
            input_vars={"vlan_id": 10},
        )
        db_session.add(deploy)
        await db_session.commit()
        await db_session.refresh(deploy)

        assert deploy.id is not None
        assert deploy.status == ConfigJobStatus.PENDING
        assert deploy.retry_count == 0

    @pytest.mark.asyncio
    async def test_deployment_status_update(
        self,
        db_session: AsyncSession,
        sample_nas: Nas,
    ):
        deploy = ConfigDeployment(
            job_uid="job-002",
            target_nas_id=sample_nas.id,
            executed_by="admin",
        )
        db_session.add(deploy)
        await db_session.commit()

        deploy.status = ConfigJobStatus.SUCCESS
        deploy.finished_at = datetime.now()
        await db_session.commit()
        await db_session.refresh(deploy)

        assert deploy.status == ConfigJobStatus.SUCCESS
        assert deploy.finished_at is not None


class TestConfigBackupCRUD:
    """Database integration tests for ConfigBackup."""

    @pytest.mark.asyncio
    async def test_create_backup(self, db_session: AsyncSession, sample_nas: Nas):
        backup = ConfigBackup(
            nas_id=sample_nas.id,
            content="hostname switch-01\ninterface vlan 10\n ip address 10.0.10.1 255.255.255.0",
            platform="ios",
            version="15.2(4)M",
            is_latest=True,
        )
        db_session.add(backup)
        await db_session.commit()
        await db_session.refresh(backup)

        assert backup.id is not None
        assert backup.is_latest is True
        assert "switch-01" in backup.content

    @pytest.mark.asyncio
    async def test_query_latest_for_device(
        self,
        db_session: AsyncSession,
        sample_nas: Nas,
    ):
        db_session.add(
            ConfigBackup(nas_id=sample_nas.id, content="old", is_latest=False),
        )
        db_session.add(
            ConfigBackup(nas_id=sample_nas.id, content="new", is_latest=True),
        )
        await db_session.commit()

        stmt = select(ConfigBackup).where(
            ConfigBackup.nas_id == sample_nas.id,
            ConfigBackup.is_latest.is_(True),
        )
        result = await db_session.execute(stmt)
        latest = result.scalars().first()
        assert latest is not None
        assert latest.content == "new"
