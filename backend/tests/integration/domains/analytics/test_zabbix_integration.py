from dataclasses import dataclass
from unittest.mock import patch

import pytest
from app.domains.observability.services.zabbix_service import ZabbixClient


@dataclass
class MetricData:
    source: str
    metric_type: str
    value: float
    unit: str
    timestamp: int


# Enterprise QA: 5. Zabbix & AI Integration


@pytest.fixture
def zabbix_service():
    return ZabbixClient(url="http://mock", user="Admin", password="zabbix")


@pytest.mark.asyncio
async def test_zabbix_get_host_by_ip(zabbix_service):
    """
    Test: Get Host By IP (Integration Contract).
    """
    with patch.object(zabbix_service, "_call") as mock_call:
        mock_call.return_value = [
            {"hostid": "10084", "host": "Zabbix server", "status": "0"}
        ]

        result = await zabbix_service.get_host_by_ip("127.0.0.1")

        assert result["hostid"] == "10084"
        assert result["host"] == "Zabbix server"


@pytest.mark.asyncio
async def test_zabbix_get_problems(zabbix_service):
    """
    Test: Get Problems (Alerts).
    """
    with patch.object(zabbix_service, "_call") as mock_call:
        mock_call.return_value = [{"eventid": "1", "name": "CPU High", "severity": "4"}]

        problems = await zabbix_service.get_problems()

        assert len(problems) == 1
        assert problems[0]["name"] == "CPU High"


@pytest.mark.asyncio
async def test_zabbix_acknowledge_problem(zabbix_service):
    """
    Test: Acknowledge Problem (Write Operation).
    """
    with patch.object(zabbix_service, "_call") as mock_call:
        mock_call.return_value = {"eventids": [1]}

        success = await zabbix_service.acknowledge_problem(["1"], "Ack via Test")

        assert success is True
