from datetime import UTC, datetime, timedelta
from typing import TYPE_CHECKING
from unittest.mock import AsyncMock, patch

import pytest
from app.domains.radius.models import RadAcct
from app.domains.radius.schemas.radius_profile import RadiusProfileCreate
from app.domains.radius.services.quota_service import quota_service
from app.domains.radius.services.radius_profile_service import profile_service
from sqlmodel import select

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession


@pytest.fixture
async def setup_quota_data(db_session: AsyncSession):
    # Create Profile with quota
    profile = await profile_service.create_profile(
        db_session,
        payload=RadiusProfileCreate(
            name="quota_100mb",
            description="100MB Quota",
            simultaneous_use=1,
        ),
        created_by="test",
    )
    # Add dummy RadCheck for quota enforcement (normally handled by logic)

    # Create active session for a user who is OVER quota
    # (Simplified test: we check if it identifies the session)
    acct = RadAcct(
        acctsessionid="S_QUOTA_OVER",
        acctuniqueid="UQ_QUOTA_OVER",
        username="over_quota_user",
        nasipaddress="10.0.0.1",
        acctstarttime=datetime.now(UTC) - timedelta(hours=2),
        acctupdatetime=datetime.now(UTC),
        acctinputoctets=150 * 1024 * 1024,  # 150MB
        acctoutputoctets=150 * 1024 * 1024,
    )
    db_session.add(acct)

    # Create a "STALE" session (no update for 2 hours)
    stale = RadAcct(
        acctsessionid="S_STALE",
        acctuniqueid="UQ_STALE",
        username="stale_user",
        nasipaddress="10.0.0.1",
        acctstarttime=datetime.now(UTC) - timedelta(hours=5),
        acctupdatetime=datetime.now(UTC) - timedelta(hours=2),  # Last update 2h ago
        acctinputoctets=1000,
        acctoutputoctets=1000,
    )
    db_session.add(stale)

    await db_session.commit()
    return profile


class TestQuotaService:
    @pytest.mark.asyncio
    async def test_reconcile_stale_sessions(
        self,
        db_session: AsyncSession,
        setup_quota_data,
    ):
        # Action: Cleanup sessions older than 60 minutes
        count = await quota_service.reconcile_stale_sessions(
            db_session,
            stale_threshold_minutes=60,
        )

        assert count >= 1

        # Verify in DB
        stmt = select(RadAcct).where(RadAcct.acctsessionid == "S_STALE")
        session = (await db_session.execute(stmt)).scalars().first()
        assert session.acctstoptime is not None
        assert session.acctterminatecause == "Stale-Session-Cleanup"

    @pytest.mark.asyncio
    async def test_enforce_quotas_logic(
        self,
        db_session: AsyncSession,
        setup_quota_data,
    ):
        # This test checks if the enforcement logic runs without crashing
        # and returns a stats dict.
        # We mock the disconnect call to avoid actual CoA being sent during unit test
        with patch(
            "app.domains.radius.services.radius_coa_service.radius_coa_service.disconnect_user",
            AsyncMock(return_value=True),
        ):
            stats = await quota_service.enforce_quotas(db_session)
            assert "checked" in stats
            assert "actions_triggered" in stats
