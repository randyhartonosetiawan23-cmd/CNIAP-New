"""
Comprehensive tests for academic domain services:
- GraduateService (graduate_service.py)
- ProfileService (profile_service.py)
"""

from __future__ import annotations

from datetime import datetime, timedelta
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.domains.academic.models.profile import AcademicProfile
from app.domains.academic.services.graduate_service import (
    GraduateService,
    graduate_service,
)
from app.domains.academic.services.profile_service import ProfileService


@pytest.fixture
def mock_session():
    session = AsyncMock()
    return session


@pytest.fixture
def graduate_svc():
    return GraduateService()


@pytest.fixture
def profile_svc():
    return ProfileService(AcademicProfile)


# =============================================================================
# GraduateService.preview_affected_users
# =============================================================================
class TestPreviewAffectedUsers:
    @pytest.mark.asyncio
    async def test_returns_count_and_sample(self, graduate_svc, mock_session):
        # First call: count
        count_result = MagicMock()
        count_result.scalar.return_value = 42

        # Second call: sample users
        user1 = MagicMock(username="user1")
        user2 = MagicMock(username="user2")
        scalars_mock = MagicMock()
        scalars_mock.all.return_value = [user1, user2]
        users_result = MagicMock()
        users_result.scalars.return_value = scalars_mock

        mock_session.execute = AsyncMock(side_effect=[count_result, users_result])

        result = await graduate_svc.preview_affected_users(
            mock_session,
            batch_year=2020,
        )
        assert result["affected_count"] == 42
        assert result["sample_users"] == ["user1", "user2"]

    @pytest.mark.asyncio
    async def test_returns_zero_when_no_users(self, graduate_svc, mock_session):
        count_result = MagicMock()
        count_result.scalar.return_value = None  # None → default 0

        scalars_mock = MagicMock()
        scalars_mock.all.return_value = []
        users_result = MagicMock()
        users_result.scalars.return_value = scalars_mock

        mock_session.execute = AsyncMock(side_effect=[count_result, users_result])

        result = await graduate_svc.preview_affected_users(
            mock_session,
            batch_year=2025,
        )
        assert result["affected_count"] == 0
        assert result["sample_users"] == []


# =============================================================================
# GraduateService.execute_rule
# =============================================================================
class TestExecuteRule:
    @pytest.mark.asyncio
    async def test_raises_when_rule_not_found(self, graduate_svc, mock_session):
        mock_session.get = AsyncMock(return_value=None)

        with pytest.raises(ValueError, match="Rule not found"):
            await graduate_svc.execute_rule(mock_session, "invalid-id")

    @pytest.mark.asyncio
    async def test_raises_when_rule_already_processed(self, graduate_svc, mock_session):
        from app.domains.academic.models.graduate_model import GraduateRuleStatus

        rule = MagicMock()
        rule.status = GraduateRuleStatus.PROCESSED
        mock_session.get = AsyncMock(return_value=rule)

        with pytest.raises(ValueError, match="already processed"):
            await graduate_svc.execute_rule(mock_session, "rule-id")

    @pytest.mark.asyncio
    async def test_returns_no_users_when_empty(self, graduate_svc, mock_session):
        from app.domains.academic.models.graduate_model import GraduateRuleStatus

        rule = MagicMock()
        rule.status = GraduateRuleStatus.PENDING
        rule.target_batch_year = 2020
        mock_session.get = AsyncMock(return_value=rule)

        scalars_mock = MagicMock()
        scalars_mock.all.return_value = []
        result_mock = MagicMock()
        result_mock.scalars.return_value = scalars_mock
        mock_session.execute = AsyncMock(return_value=result_mock)
        mock_session.commit = AsyncMock()

        result = await graduate_svc.execute_rule(mock_session, "rule-id")
        assert result["count"] == 0
        assert "No users" in result["status"]
        assert rule.status == GraduateRuleStatus.PROCESSED
        assert rule.affected_count == 0

    @pytest.mark.asyncio
    async def test_executes_and_inserts_new_radcheck(self, graduate_svc, mock_session):
        from app.domains.academic.models.graduate_model import GraduateRuleStatus

        rule = MagicMock()
        rule.status = GraduateRuleStatus.PENDING
        rule.target_batch_year = 2020
        mock_session.get = AsyncMock(return_value=rule)

        # Users exist
        usernames_scalars = MagicMock()
        usernames_scalars.all.return_value = ["alice", "bob"]
        usernames_result = MagicMock()
        usernames_result.scalars.return_value = usernames_scalars

        # No existing RadCheck for each user
        no_existing = MagicMock()
        no_existing.scalars.return_value = MagicMock(first=MagicMock(return_value=None))

        call_count = [0]

        async def execute_side(stmt, *args, **kwargs):
            if call_count[0] == 0:
                call_count[0] += 1
                return usernames_result
            # Subsequent: RadCheck lookup (no existing)
            result = MagicMock()
            result.scalars.return_value = MagicMock(first=MagicMock(return_value=None))
            return result

        mock_session.execute = AsyncMock(side_effect=execute_side)
        mock_session.add = MagicMock()
        mock_session.commit = AsyncMock()

        result = await graduate_svc.execute_rule(mock_session, "rule-id")
        assert result["count"] == 2
        assert result["status"] == "executed"

    @pytest.mark.asyncio
    async def test_executes_and_updates_existing_radcheck(
        self,
        graduate_svc,
        mock_session,
    ):
        from app.domains.academic.models.graduate_model import GraduateRuleStatus

        rule = MagicMock()
        rule.status = GraduateRuleStatus.PENDING
        rule.target_batch_year = 2020
        mock_session.get = AsyncMock(return_value=rule)

        usernames_scalars = MagicMock()
        usernames_scalars.all.return_value = ["alice"]
        usernames_result = MagicMock()
        usernames_result.scalars.return_value = usernames_scalars

        # Existing RadCheck
        existing_radcheck = MagicMock(value="5")
        call_count = [0]

        async def execute_side(stmt, *args, **kwargs):
            if call_count[0] == 0:
                call_count[0] += 1
                return usernames_result
            result = MagicMock()
            result.scalars.return_value = MagicMock(
                first=MagicMock(return_value=existing_radcheck),
            )
            return result

        mock_session.execute = AsyncMock(side_effect=execute_side)
        mock_session.add = MagicMock()
        mock_session.commit = AsyncMock()

        result = await graduate_svc.execute_rule(mock_session, "rule-id")
        assert result["count"] == 1
        assert existing_radcheck.value == "0"


# =============================================================================
# ProfileService.get_by_username
# =============================================================================
class TestProfileServiceGetByUsername:
    @pytest.mark.asyncio
    async def test_returns_profile(self, profile_svc, mock_session):
        profile = MagicMock(username="alice")
        mock_session.get = AsyncMock(return_value=profile)
        result = await profile_svc.get_by_username(mock_session, "alice")
        assert result is profile

    @pytest.mark.asyncio
    async def test_returns_none_when_not_found(self, profile_svc, mock_session):
        mock_session.get = AsyncMock(return_value=None)
        result = await profile_svc.get_by_username(mock_session, "unknown")
        assert result is None


# =============================================================================
# ProfileService.create_or_update
# =============================================================================
class TestProfileServiceCreateOrUpdate:
    @pytest.mark.asyncio
    async def test_creates_new_profile(self, profile_svc, mock_session):
        mock_session.get = AsyncMock(return_value=None)
        mock_session.add = MagicMock()
        mock_session.commit = AsyncMock()
        mock_session.refresh = AsyncMock()

        profile = MagicMock()
        with patch(
            "app.domains.academic.services.profile_service.AcademicProfile",
            return_value=profile,
        ):
            await profile_svc.create_or_update(
                mock_session,
                "alice",
                batch_year=2020,
            )
            mock_session.add.assert_called_with(profile)
            mock_session.commit.assert_awaited_once()

    @pytest.mark.asyncio
    async def test_updates_existing_profile(self, profile_svc, mock_session):
        existing = MagicMock()
        existing.batch_year = 2019
        mock_session.get = AsyncMock(return_value=existing)
        mock_session.add = MagicMock()
        mock_session.commit = AsyncMock()
        mock_session.refresh = AsyncMock()

        await profile_svc.create_or_update(
            mock_session,
            "alice",
            batch_year=2020,
        )
        assert existing.batch_year == 2020
        mock_session.add.assert_called_with(existing)


# =============================================================================
# ProfileService.check_password_expiry
# =============================================================================
class TestCheckPasswordExpiry:
    @pytest.mark.asyncio
    async def test_returns_false_when_not_found(self, profile_svc, mock_session):
        mock_session.get = AsyncMock(return_value=None)
        result = await profile_svc.check_password_expiry(mock_session, "unknown")
        assert result["must_change"] is False
        assert result["expired"] is False

    @pytest.mark.asyncio
    async def test_returns_expired_true_when_past(self, profile_svc, mock_session):
        profile = MagicMock()
        profile.password_expires_at = datetime.now().astimezone() - timedelta(days=1)
        profile.must_change_password = False
        mock_session.get = AsyncMock(return_value=profile)

        result = await profile_svc.check_password_expiry(mock_session, "alice")
        assert result["expired"] is True
        assert result["must_change"] is True

    @pytest.mark.asyncio
    async def test_returns_not_expired_when_future(self, profile_svc, mock_session):
        profile = MagicMock()
        profile.password_expires_at = datetime.now().astimezone() + timedelta(days=30)
        profile.must_change_password = False
        mock_session.get = AsyncMock(return_value=profile)

        result = await profile_svc.check_password_expiry(mock_session, "alice")
        assert result["expired"] is False
        assert result["must_change"] is False

    @pytest.mark.asyncio
    async def test_must_change_true_even_not_expired(self, profile_svc, mock_session):
        profile = MagicMock()
        profile.password_expires_at = datetime.now().astimezone() + timedelta(days=30)
        profile.must_change_password = True
        mock_session.get = AsyncMock(return_value=profile)

        result = await profile_svc.check_password_expiry(mock_session, "alice")
        assert result["must_change"] is True
        assert result["expired"] is False

    @pytest.mark.asyncio
    async def test_no_expiry_date_set(self, profile_svc, mock_session):
        profile = MagicMock()
        profile.password_expires_at = None
        profile.must_change_password = False
        mock_session.get = AsyncMock(return_value=profile)

        result = await profile_svc.check_password_expiry(mock_session, "alice")
        assert result["expired"] is False
        assert result["must_change"] is False


# =============================================================================
# Singletons
# =============================================================================
class TestSingletons:
    def test_graduate_service_singleton(self):
        assert isinstance(graduate_service, GraduateService)
