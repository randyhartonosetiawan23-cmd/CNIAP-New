# ==============================================================================
# Tests: Device Credential Model - CNIAP Enterprise v0.9
# ==============================================================================
# Purpose: Test DeviceCredential CRUD, defaults, encrypted fields
# ==============================================================================

from typing import TYPE_CHECKING

import pytest
from app.domains.topology.models.credential_model import DeviceCredential
from sqlmodel import select

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

# ==============================================================================
# Instantiation Tests
# ==============================================================================


class TestDeviceCredentialInstantiation:
    """Tests for DeviceCredential model instantiation."""

    def test_defaults(self):
        cred = DeviceCredential(name="SSH Default")
        assert cred.protocol == "ssh"
        assert cred.port == 22
        assert cred.is_active is True
        assert cred.username is None
        assert cred.password_enc is None
        assert cred.private_key_enc is None
        assert cred.community is None
        assert cred.security_level == "authPriv"
        assert cred.auth_protocol == "SHA256"
        assert cred.priv_protocol == "AES256"
        assert cred.api_key is None

    def test_ssh_credential(self):
        cred = DeviceCredential(
            name="Core Router SSH",
            protocol="ssh",
            username="admin",
            port=22,
        )
        assert cred.protocol == "ssh"
        assert cred.username == "admin"

    def test_snmp_credential(self):
        cred = DeviceCredential(
            name="SNMP v2 Read",
            protocol="snmp_v2",
            community="public",
        )
        assert cred.protocol == "snmp_v2"
        assert cred.community == "public"

    def test_api_credential(self):
        cred = DeviceCredential(
            name="UniFi API",
            protocol="api",
            api_key="test-key-123",
        )
        assert cred.protocol == "api"
        assert cred.api_key == "test-key-123"


# ==============================================================================
# CRUD Tests (DB Integration)
# ==============================================================================


class TestDeviceCredentialCRUD:
    """Database integration tests for DeviceCredential."""

    @pytest.mark.asyncio
    async def test_create_and_read(self, db_session: AsyncSession):
        cred = DeviceCredential(
            name="Test SSH Cred",
            protocol="ssh",
            username="testuser",
            port=22,
        )
        db_session.add(cred)
        await db_session.commit()
        await db_session.refresh(cred)

        assert cred.id is not None
        assert cred.created_at is not None

    @pytest.mark.asyncio
    async def test_query_by_protocol(self, db_session: AsyncSession):
        db_session.add(DeviceCredential(name="SSH 1", protocol="ssh"))
        db_session.add(DeviceCredential(name="SNMP 1", protocol="snmp_v2"))
        db_session.add(DeviceCredential(name="SSH 2", protocol="ssh"))
        await db_session.commit()

        stmt = select(DeviceCredential).where(DeviceCredential.protocol == "ssh")
        result = await db_session.execute(stmt)
        ssh_creds = result.scalars().all()
        assert len(ssh_creds) == 2

    @pytest.mark.asyncio
    async def test_deactivate(self, db_session: AsyncSession):
        cred = DeviceCredential(name="To Deactivate")
        db_session.add(cred)
        await db_session.commit()

        cred.is_active = False
        await db_session.commit()
        await db_session.refresh(cred)
        assert cred.is_active is False

    @pytest.mark.asyncio
    async def test_query_active_only(self, db_session: AsyncSession):
        db_session.add(DeviceCredential(name="Active", is_active=True))
        db_session.add(DeviceCredential(name="Inactive", is_active=False))
        await db_session.commit()

        stmt = select(DeviceCredential).where(DeviceCredential.is_active.is_(True))
        result = await db_session.execute(stmt)
        active = result.scalars().all()
        assert all(c.is_active for c in active)
