from datetime import time
from unittest.mock import AsyncMock, MagicMock

import pytest
from app.domains.policy.models.time import PolicyAction, TimeBasedPolicy
from app.domains.policy.services.time_service import time_policy_service


@pytest.fixture
def mock_session():
    session = AsyncMock()
    session.execute = AsyncMock()
    return session


@pytest.mark.asyncio
async def test_create_policy(mock_session):
    policy = await time_policy_service.create_policy(
        mock_session,
        name="Test Policy",
        start_time=time(9, 0),
        end_time=time(17, 0),
        days=["monday"],
        action=PolicyAction.ALLOW,
    )

    assert isinstance(policy, TimeBasedPolicy)
    assert policy.name == "Test Policy"
    assert policy.start_time == time(9, 0)
    mock_session.add.assert_called_once()
    mock_session.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_get_policies(mock_session):
    p1 = MagicMock(spec=TimeBasedPolicy)
    p1.priority = 10

    mock_res = MagicMock()
    mock_res.scalars.return_value.all.return_value = [p1]
    mock_session.execute.return_value = mock_res

    policies = await time_policy_service.get_policies(mock_session, active_only=True)
    assert len(policies) == 1
    assert policies[0] == p1


@pytest.mark.asyncio
async def test_update_policy(mock_session):
    p1 = TimeBasedPolicy(
        name="Old",
        start_time=time(0, 0),
        end_time=time(1, 0),
        days_of_week=[],
    )
    mock_session.get.return_value = p1

    updated = await time_policy_service.update_policy(
        mock_session,
        policy_id=1,
        name="New Name",
    )

    assert updated.name == "New Name"
    mock_session.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_delete_policy(mock_session):
    p1 = TimeBasedPolicy()
    p1.is_active = True
    mock_session.get.return_value = p1

    success = await time_policy_service.delete_policy(mock_session, 1)

    assert success is True
    assert p1.is_active is False
    mock_session.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_evaluate_access_allow(mock_session):
    # Policy: Allow 9-17
    p1 = MagicMock(spec=TimeBasedPolicy)
    p1.id = 1
    p1.name = "Work Hours"
    p1.priority = 10
    p1.target_users = []
    p1.target_groups = []
    p1.action = PolicyAction.ALLOW
    p1.is_currently_active.return_value = True  # In window

    mock_res = MagicMock()
    mock_res.scalars.return_value.all.return_value = [p1]
    mock_session.execute.return_value = mock_res

    result = await time_policy_service.evaluate_access(mock_session, "user", [])

    assert result["allowed"] is True
    assert result["reason"] == "allowed_by:Work Hours"


@pytest.mark.asyncio
async def test_evaluate_access_deny(mock_session):
    # Policy: Deny 9-17
    p1 = MagicMock(spec=TimeBasedPolicy)
    p1.id = 1
    p1.name = "Block Hours"
    p1.priority = 10
    p1.target_users = []
    p1.target_groups = []
    p1.action = PolicyAction.DENY
    p1.is_currently_active.return_value = True  # In window

    mock_res = MagicMock()
    mock_res.scalars.return_value.all.return_value = [p1]
    mock_session.execute.return_value = mock_res

    result = await time_policy_service.evaluate_access(mock_session, "user", [])

    assert result["allowed"] is False
    assert result["reason"] == "denied_by:Block Hours"


@pytest.mark.asyncio
async def test_evaluate_access_limit(mock_session):
    # Policy: Limit
    p1 = MagicMock(spec=TimeBasedPolicy)
    p1.id = 1
    p1.name = "Limit Hours"
    p1.priority = 10
    p1.target_users = []
    p1.target_groups = []
    p1.action = PolicyAction.LIMIT
    p1.limit_upload_kbps = 100
    p1.limit_download_kbps = 200
    p1.is_currently_active.return_value = True

    mock_res = MagicMock()
    mock_res.scalars.return_value.all.return_value = [p1]
    mock_session.execute.return_value = mock_res

    result = await time_policy_service.evaluate_access(mock_session, "user", [])

    assert result["allowed"] is True
    assert result["reason"] == "limited_by:Limit Hours"
    assert result["bandwidth_limit"] == {"upload": 100, "download": 200}


@pytest.mark.asyncio
async def test_get_policy(mock_session):
    p1 = MagicMock(spec=TimeBasedPolicy)
    p1.id = 1
    mock_session.get.return_value = p1

    res = await time_policy_service.get_policy(mock_session, 1)
    assert res == p1


@pytest.mark.asyncio
async def test_update_policy_not_found(mock_session):
    mock_session.get.return_value = None
    res = await time_policy_service.update_policy(mock_session, 99, name="new")
    assert res is None


@pytest.mark.asyncio
async def test_get_schedule_templates(mock_session):
    s1 = MagicMock()
    s1.name = "Business"
    mock_res = MagicMock()
    mock_res.scalars.return_value.all.return_value = [s1]
    mock_session.execute.return_value = mock_res

    res = await time_policy_service.get_schedule_templates(mock_session)
    assert len(res) == 1
    assert res[0].name == "Business"


@pytest.mark.asyncio
async def test_seed_default_schedules_partial(mock_session):
    # Mock one exists, one doesn't (simplified logic via side effect)

    # First call returns something (exists), subsequent return None (create)
    mock_res_exists = MagicMock()
    mock_res_exists.scalar_one_or_none.return_value = MagicMock()

    mock_res_missing = MagicMock()
    mock_res_missing.scalar_one_or_none.return_value = None

    mock_session.execute.side_effect = [
        mock_res_exists,
        mock_res_missing,
        mock_res_missing,
        mock_res_missing,
    ]

    count = await time_policy_service.seed_default_schedules(mock_session)

    assert count == 3
