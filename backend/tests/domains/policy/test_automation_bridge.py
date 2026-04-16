from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.domains.policy.models.policy import PolicyMode, PolicyRule
from app.domains.policy.services.automation_bridge import PolicyAutomationBridge
from app.domains.radius.models.radius_models import Nas as NAS
from app.domains.radius.models.radius_models import NasType


@pytest.fixture
def bridge():
    return PolicyAutomationBridge()


@pytest.fixture
def mock_session():
    session = AsyncMock()
    session.execute = AsyncMock()
    return session


@pytest.fixture
def mock_policy():
    policy = MagicMock(spec=PolicyRule)
    policy.id = 1
    policy.name = "Test Policy"
    policy.mode = PolicyMode.ENFORCE
    policy.conditions = {"rules": [{"field": "ip", "op": "eq", "value": "1.1.1.1"}]}
    policy.effect = MagicMock()
    policy.effect.value = "permit"
    policy.version = 1
    return policy


@pytest.fixture
def mock_device():
    device = MagicMock(spec=NAS)
    device.id = 101
    device.shortname = "nas1"
    device.type_ = NasType.CISCO
    return device


@pytest.mark.asyncio
async def test_deploy_policy_to_device_disabled(
    bridge,
    mock_session,
    mock_policy,
    mock_device,
):
    mock_policy.mode = PolicyMode.DISABLED
    result = await bridge.deploy_policy_to_device(
        mock_session,
        mock_policy,
        mock_device,
    )
    assert result["success"] is False
    assert result["error"] == "Policy is disabled"


@pytest.mark.asyncio
async def test_deploy_policy_to_device_success(
    bridge,
    mock_session,
    mock_policy,
    mock_device,
):
    # Mock template
    mock_template = MagicMock()
    mock_template.generate_acl.return_value = ["permit ip any any"]

    # Mock Nornir
    mock_nornir = AsyncMock()
    mock_nornir.push_config.return_value = {"status": "success", "output": "ok"}

    with (
        patch(
            "app.domains.policy.services.automation_bridge.get_template",
            return_value=mock_template,
        ),
        patch(
            "app.domains.policy.services.automation_bridge.get_nornir_service",
            new_callable=AsyncMock,
        ) as mock_get_nornir,
    ):
        mock_get_nornir.return_value = mock_nornir

        result = await bridge.deploy_policy_to_device(
            mock_session,
            mock_policy,
            mock_device,
            dry_run=False,
        )

        assert result["success"] is True
        assert result["commands_sent"] == 1
        mock_nornir.initialize.assert_awaited_once()
        mock_nornir.push_config.assert_awaited_once()


@pytest.mark.asyncio
async def test_deploy_policy_to_device_unsupported_vendor(
    bridge,
    mock_session,
    mock_policy,
    mock_device,
):
    with patch(
        "app.domains.policy.services.automation_bridge.get_template",
        side_effect=ValueError("Unsupported"),
    ):
        result = await bridge.deploy_policy_to_device(
            mock_session,
            mock_policy,
            mock_device,
        )
        assert result["success"] is False
        assert "Unsupported vendor" in result["error"]


@pytest.mark.asyncio
async def test_deploy_policy_to_device_nornir_error(
    bridge,
    mock_session,
    mock_policy,
    mock_device,
):
    mock_template = MagicMock()
    mock_template.generate_acl.return_value = ["cmd"]

    with (
        patch(
            "app.domains.policy.services.automation_bridge.get_template",
            return_value=mock_template,
        ),
        patch(
            "app.domains.policy.services.automation_bridge.get_nornir_service",
            side_effect=Exception("Nornir Fail"),
        ),
    ):
        result = await bridge.deploy_policy_to_device(
            mock_session,
            mock_policy,
            mock_device,
        )
        assert result["success"] is False
        assert "Nornir Fail" in result["error"]


@pytest.mark.asyncio
async def test_deploy_policy_bulk(bridge, mock_session, mock_policy):
    # Mock session returning 2 devices
    dev1 = MagicMock(spec=NAS)
    dev1.id = 1
    dev1.type_ = NasType.CISCO
    dev2 = MagicMock(spec=NAS)
    dev2.id = 2
    dev2.type_ = NasType.MIKROTIK

    mock_res = MagicMock()
    mock_res.scalars.return_value.all.return_value = [dev1, dev2]
    mock_session.execute.return_value = mock_res

    # Mock deploy_single
    with patch.object(bridge, "deploy_policy_to_device") as mock_deploy:
        mock_deploy.side_effect = [{"success": True}, {"success": False}]

        result = await bridge.deploy_policy_bulk(mock_session, mock_policy)

        assert result["total_devices"] == 2
        assert result["success_count"] == 1
        assert result["fail_count"] == 1
        assert result["success"] is False  # because one failed
        assert mock_deploy.call_count == 2


@pytest.mark.asyncio
async def test_remove_policy_from_devices(bridge, mock_session, mock_policy):
    dev1 = MagicMock(spec=NAS)
    dev1.id = 1
    dev1.type_ = NasType.CISCO
    dev1.shortname = "d1"

    mock_res = MagicMock()
    mock_res.scalars.return_value.all.return_value = [dev1]
    mock_session.execute.return_value = mock_res

    mock_template = MagicMock()
    mock_template.generate_remove_acl.return_value = ["no access-list"]

    mock_nornir = AsyncMock()
    mock_nornir.push_config.return_value = {"status": "success"}

    with (
        patch(
            "app.domains.policy.services.automation_bridge.get_template",
            return_value=mock_template,
        ),
        patch(
            "app.domains.policy.services.automation_bridge.get_nornir_service",
            new_callable=AsyncMock,
        ) as mock_get_nornir,
    ):
        mock_get_nornir.return_value = mock_nornir

        result = await bridge.remove_policy_from_devices(mock_session, mock_policy)

        assert result["removed_from"] == 1
        assert result["results"][0]["success"] is True


@pytest.mark.asyncio
async def test_sync_all_policies(bridge, mock_session):
    p1 = MagicMock(spec=PolicyRule)
    p1.priority = 10

    mock_res = MagicMock()
    mock_res.scalars.return_value.all.return_value = [p1]
    mock_session.execute.return_value = mock_res

    with patch.object(
        bridge,
        "deploy_policy_bulk",
        return_value={"success": True},
    ) as mock_bulk:
        result = await bridge.sync_all_policies(mock_session)

        assert result["policies_processed"] == 1
        mock_bulk.assert_awaited_once()


@pytest.mark.asyncio
async def test_notify_engines(bridge, mock_policy):
    with patch(
        "app.domains.policy.services.automation_bridge.send_to_rust_engine",
        new_callable=AsyncMock,
    ) as mock_send:
        await bridge.notify_engines([mock_policy])

        mock_send.assert_awaited_once()
        call_args = mock_send.call_args
        assert call_args.kwargs["queue"] == "rust.policy.update"
        message = call_args.kwargs["message"]
        # Verify message structure
        assert message.policy_version == 1
        assert len(message.rules) == 1
        assert message.rules[0].id == mock_policy.id
