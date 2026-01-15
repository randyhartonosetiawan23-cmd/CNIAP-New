from unittest.mock import MagicMock, patch

import pytest
from app.domains.automation.services.nornir_service import NornirService


@pytest.mark.asyncio
async def test_run_command_success():
    """Test running a command via Nornir service."""
    mock_runner = MagicMock()
    mock_agg_result = MagicMock()

    # Mock Nornir result object structure
    mock_task_result = MagicMock()
    mock_task_result.result = "Packet loss: 0%"
    mock_task_result.failed = False

    # Structure: AggregatedResult is dict-like {host: MultiResult([TaskResult])}
    mock_agg_result = {
        "switch-01": [mock_task_result]
    }
    mock_runner.run.return_value = mock_agg_result

    with patch("app.domains.automation.services.nornir_service.InitNornir") as mock_init:
        # Mock the Nornir instance
        mock_nornir = MagicMock()
        mock_nornir.filter.return_value = mock_runner
        mock_init.return_value = mock_nornir

        service = NornirService()
        results = await service.run_command(
            devices=["switch-01"],
            command="ping 8.8.8.8"
        )

        assert len(results) == 1
        assert results[0].device_name == "switch-01"
        assert results[0].output == "Packet loss: 0%"
        assert results[0].success is True

@pytest.mark.asyncio
async def test_run_config_failure():
    """Test failure in config propagation."""
    mock_runner = MagicMock()

    mock_task_result = MagicMock()
    mock_task_result.result = "Syntax error"
    mock_task_result.failed = True
    mock_task_result.exception = Exception("Config failed")

    mock_agg_result = {
        "router-01": [mock_task_result]
    }
    mock_runner.run.return_value = mock_agg_result

    with patch("app.domains.automation.services.nornir_service.InitNornir") as mock_init:
        mock_nornir = MagicMock()
        mock_nornir.filter.return_value = mock_runner
        mock_init.return_value = mock_nornir

        service = NornirService()
        results = await service.configure_devices(
            devices=["router-01"],
            config_commands=["interface eth0", "bad command"]
        )

        assert results[0].success is False
        assert "Syntax error" in results[0].output
