# ==============================================================================
# Tests: Consent Tracking Model - CNIAP Enterprise v0.9
# ==============================================================================
# Purpose: Test ConsentTracking CRUD, defaults, privacy compliance
# ==============================================================================

import uuid
from datetime import datetime
from typing import TYPE_CHECKING

import pytest
from app.domains.security.models.consent_model import ConsentTracking
from sqlmodel import select

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

# ==============================================================================
# Instantiation Tests
# ==============================================================================


class TestConsentTrackingInstantiation:
    """Tests for ConsentTracking model instantiation."""

    def test_defaults(self):
        consent = ConsentTracking(
            user_id="user-001",
            consent_type="terms_of_service",
        )
        assert isinstance(consent.id, uuid.UUID)
        assert consent.version == "1.0"
        assert consent.ip_address is None
        assert consent.user_agent is None
        assert consent.revoked_at is None

    def test_full_creation(self):
        consent = ConsentTracking(
            user_id="student-42",
            consent_type="cookie_policy",
            version="2.1",
            ip_address="192.168.1.100",
            user_agent="Mozilla/5.0 (Linux)",
        )
        assert consent.consent_type == "cookie_policy"
        assert consent.version == "2.1"
        assert consent.ip_address == "192.168.1.100"

    def test_uuid_unique(self):
        c1 = ConsentTracking(user_id="u1", consent_type="tos")
        c2 = ConsentTracking(user_id="u2", consent_type="tos")
        assert c1.id != c2.id


# ==============================================================================
# CRUD Tests (DB Integration)
# ==============================================================================


class TestConsentTrackingCRUD:
    """Database integration tests for ConsentTracking."""

    @pytest.mark.asyncio
    async def test_create_and_read(self, db_session: AsyncSession):
        consent = ConsentTracking(
            user_id="student-001",
            consent_type="terms_of_service",
            ip_address="10.0.1.50",
            user_agent="pytest-agent",
        )
        db_session.add(consent)
        await db_session.commit()
        await db_session.refresh(consent)

        assert consent.id is not None
        assert consent.granted_at is not None

    @pytest.mark.asyncio
    async def test_query_by_user(self, db_session: AsyncSession):
        db_session.add(ConsentTracking(user_id="user-A", consent_type="tos"))
        db_session.add(ConsentTracking(user_id="user-A", consent_type="cookies"))
        db_session.add(ConsentTracking(user_id="user-B", consent_type="tos"))
        await db_session.commit()

        stmt = select(ConsentTracking).where(ConsentTracking.user_id == "user-A")
        result = await db_session.execute(stmt)
        consents = result.scalars().all()
        assert len(consents) == 2

    @pytest.mark.asyncio
    async def test_revoke_consent(self, db_session: AsyncSession):
        consent = ConsentTracking(
            user_id="revoke-user",
            consent_type="terms_of_service",
        )
        db_session.add(consent)
        await db_session.commit()

        consent.revoked_at = datetime.now()
        await db_session.commit()
        await db_session.refresh(consent)

        assert consent.revoked_at is not None

    @pytest.mark.asyncio
    async def test_query_by_consent_type(self, db_session: AsyncSession):
        db_session.add(ConsentTracking(user_id="u1", consent_type="tos"))
        db_session.add(ConsentTracking(user_id="u2", consent_type="privacy_policy"))
        await db_session.commit()

        stmt = select(ConsentTracking).where(
            ConsentTracking.consent_type == "privacy_policy",
        )
        result = await db_session.execute(stmt)
        found = result.scalars().all()
        assert len(found) == 1
        assert found[0].consent_type == "privacy_policy"
