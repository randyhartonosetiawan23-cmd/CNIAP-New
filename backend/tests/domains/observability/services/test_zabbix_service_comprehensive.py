import pytest
import respx
from app.domains.observability.services.zabbix_service import (
    ZabbixClient,
)
from httpx import Response


@pytest.fixture
def zabbix_client():
    return ZabbixClient(
        url="http://mock-zabbix/api_jsonrpc.php",
        user="Admin",
        password="zabbix_password",
    )


@pytest.mark.asyncio
async def test_get_hosts_extended(zabbix_client):
    zabbix_client._auth_token = "valid_token"

    with respx.mock(base_url="http://mock-zabbix") as respx_mock:
        respx_mock.post("/api_jsonrpc.php").mock(
            return_value=Response(
                200,
                json={
                    "jsonrpc": "2.0",
                    "result": [
                        {
                            "hostid": "1",
                            "name": "Host Extended",
                            "status": "0",
                            "inventory": {"os": "Linux", "location": "Server Room"},
                        },
                    ],
                    "id": 1,
                },
            ),
        )

        hosts = await zabbix_client.get_hosts_extended()
        assert len(hosts) == 1
        assert hosts[0]["name"] == "Host Extended"
        assert hosts[0]["inventory"]["os"] == "Linux"


@pytest.mark.asyncio
async def test_get_host_by_ip(zabbix_client):
    zabbix_client._auth_token = "valid_token"

    with respx.mock(base_url="http://mock-zabbix") as respx_mock:
        respx_mock.post("/api_jsonrpc.php").mock(
            return_value=Response(
                200,
                json={
                    "jsonrpc": "2.0",
                    "result": [{"hostid": "1", "host": "Found Host"}],
                    "id": 1,
                },
            ),
        )

        host = await zabbix_client.get_host_by_ip("192.168.1.100")
        assert host["host"] == "Found Host"


@pytest.mark.asyncio
async def test_problem_management(zabbix_client):
    zabbix_client._auth_token = "valid_token"

    with respx.mock(base_url="http://mock-zabbix") as respx_mock:
        # Mock problem.get
        respx_mock.post("/api_jsonrpc.php", json__method="problem.get").mock(
            return_value=Response(
                200,
                json={
                    "jsonrpc": "2.0",
                    "result": [{"eventid": "101", "severity": "4"}],
                    "id": 1,
                },
            ),
        )

        # Mock event.acknowledge
        respx_mock.post("/api_jsonrpc.php", json__method="event.acknowledge").mock(
            return_value=Response(
                200,
                json={
                    "jsonrpc": "2.0",
                    "result": {"eventids": ["101"]},
                    "id": 1,
                },
            ),
        )

        problems = await zabbix_client.get_problems()
        assert len(problems) == 1
        assert problems[0]["eventid"] == "101"

        ack_result = await zabbix_client.acknowledge_problem(
            ["101"],
            "Fixed",
            close=True,
        )
        assert ack_result is True


@pytest.mark.asyncio
async def test_metrics_history(zabbix_client):
    zabbix_client._auth_token = "valid_token"

    with respx.mock(base_url="http://mock-zabbix") as respx_mock:
        # Mock item.get
        respx_mock.post("/api_jsonrpc.php", json__method="item.get").mock(
            return_value=Response(
                200,
                json={
                    "jsonrpc": "2.0",
                    "result": [
                        {
                            "itemid": "500",
                            "key_": "system.cpu.load",
                            "name": "CPU Load",
                            "value_type": "0",
                        },
                    ],
                    "id": 1,
                },
            ),
        )

        # Mock history.get
        respx_mock.post("/api_jsonrpc.php", json__method="history.get").mock(
            return_value=Response(
                200,
                json={
                    "jsonrpc": "2.0",
                    "result": [
                        {"clock": "1678886400", "value": "0.5"},
                        {"clock": "1678886460", "value": "0.6"},
                    ],
                    "id": 1,
                },
            ),
        )

        history = await zabbix_client.get_item_history("1", ["system.cpu.load"])
        assert len(history) == 1
        assert history[0]["item"]["key_"] == "system.cpu.load"
        assert len(history[0]["history"]) == 2


@pytest.mark.asyncio
async def test_get_graph_data(zabbix_client):
    # This also tests get_item_history implicitly but transforms output
    zabbix_client._auth_token = "valid_token"

    with respx.mock(base_url="http://mock-zabbix") as respx_mock:
        # Mock item.get
        respx_mock.post("/api_jsonrpc.php", json__method="item.get").mock(
            return_value=Response(
                200,
                json={
                    "jsonrpc": "2.0",
                    "result": [
                        {
                            "itemid": "500",
                            "key_": "system.cpu.load",
                            "name": "CPU Load",
                            "value_type": "0",
                        },
                    ],
                    "id": 1,
                },
            ),
        )

        # Mock history.get
        respx_mock.post("/api_jsonrpc.php", json__method="history.get").mock(
            return_value=Response(
                200,
                json={
                    "jsonrpc": "2.0",
                    "result": [
                        {"clock": "1600000000", "value": "1.0"},
                        {"clock": "1600000060", "value": "2.0"},
                    ],
                    "id": 1,
                },
            ),
        )

        graph = await zabbix_client.get_graph_data("1", ["system.cpu.load"])
        assert graph["host_id"] == "1"
        assert len(graph["series"]) == 1
        series = graph["series"][0]
        assert series["key"] == "system.cpu.load"
        assert len(series["data"]) == 2
        assert series["data"][0]["value"] == 1.0


@pytest.mark.asyncio
async def test_host_management(zabbix_client):
    zabbix_client._auth_token = "valid_token"

    with respx.mock(base_url="http://mock-zabbix") as respx_mock:
        # Mock host.update
        respx_mock.post("/api_jsonrpc.php", json__method="host.update").mock(
            return_value=Response(
                200,
                json={
                    "jsonrpc": "2.0",
                    "result": {"hostids": ["1"]},
                    "id": 1,
                },
            ),
        )

        # Mock host.delete
        respx_mock.post("/api_jsonrpc.php", json__method="host.delete").mock(
            return_value=Response(
                200,
                json={
                    "jsonrpc": "2.0",
                    "result": {"hostids": ["1"]},
                    "id": 1,
                },
            ),
        )

        update_res = await zabbix_client.update_host("1", name="Updated Name")
        assert update_res is True

        delete_res = await zabbix_client.delete_host("1")
        assert delete_res is True


@pytest.mark.asyncio
async def test_get_sla_report(zabbix_client):
    zabbix_client._auth_token = "valid_token"

    with respx.mock(base_url="http://mock-zabbix") as respx_mock:
        # Mock host.get for availability
        # 2 hosts available, 1 unavailable
        respx_mock.post("/api_jsonrpc.php", json__method="host.get").mock(
            return_value=Response(
                200,
                json={
                    "jsonrpc": "2.0",
                    "result": [
                        {"hostid": "1", "available": "1"},
                        {"hostid": "2", "available": "1"},
                        {"hostid": "3", "available": "2"},
                    ],
                    "id": 1,
                },
            ),
        )

        report = await zabbix_client.get_sla_report()
        # 2 out of 3 = 66.666... % -> 66.67
        assert report["hosts_total"] == 3
        assert report["hosts_available"] == 2
        assert report["availability"] == 66.67


@pytest.mark.asyncio
async def test_config_data_retrieval(zabbix_client):
    zabbix_client._auth_token = "valid_token"

    with respx.mock(base_url="http://mock-zabbix") as respx_mock:
        # Mock hostgroup.get
        respx_mock.post("/api_jsonrpc.php", json__method="hostgroup.get").mock(
            return_value=Response(
                200,
                json={
                    "jsonrpc": "2.0",
                    "result": [{"groupid": "10", "name": "Servers"}],
                    "id": 1,
                },
            ),
        )

        # Mock template.get
        respx_mock.post("/api_jsonrpc.php", json__method="template.get").mock(
            return_value=Response(
                200,
                json={
                    "jsonrpc": "2.0",
                    "result": [{"templateid": "100", "name": "Linux OS"}],
                    "id": 1,
                },
            ),
        )

        # Mock trigger.get
        respx_mock.post("/api_jsonrpc.php", json__method="trigger.get").mock(
            return_value=Response(
                200,
                json={
                    "jsonrpc": "2.0",
                    "result": [{"triggerid": "999", "description": "High CPU"}],
                    "id": 1,
                },
            ),
        )

        groups = await zabbix_client.get_host_groups()
        assert groups[0]["name"] == "Servers"

        templates = await zabbix_client.get_templates()
        assert templates[0]["name"] == "Linux OS"

        triggers = await zabbix_client.get_triggers()
        assert triggers[0]["description"] == "High CPU"
