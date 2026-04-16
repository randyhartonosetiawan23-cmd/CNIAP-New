import pytest
import respx
from app.domains.observability.services.zabbix_service import (
    ZabbixAPIError,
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
async def test_health_check_success(zabbix_client):
    with respx.mock(base_url="http://mock-zabbix") as respx_mock:
        respx_mock.post("/api_jsonrpc.php").mock(
            return_value=Response(
                200,
                json={
                    "jsonrpc": "2.0",
                    "result": "6.4.0",
                    "id": 1,
                },
            ),
        )

        health = await zabbix_client.health_check()
        assert health["connected"] is True
        assert health["version"] == "6.4.0"


@pytest.mark.asyncio
async def test_health_check_failure(zabbix_client):
    with respx.mock(base_url="http://mock-zabbix") as respx_mock:
        respx_mock.post("/api_jsonrpc.php").mock(return_value=Response(500))

        health = await zabbix_client.health_check()
        assert health["connected"] is False
        assert "error" in health


@pytest.mark.asyncio
async def test_authenticate_success(zabbix_client):
    with respx.mock(base_url="http://mock-zabbix") as respx_mock:
        respx_mock.post("/api_jsonrpc.php").mock(
            return_value=Response(
                200,
                json={
                    "jsonrpc": "2.0",
                    "result": "auth_token_123",
                    "id": 1,
                },
            ),
        )

        token = await zabbix_client.authenticate()
        assert token == "auth_token_123"
        assert zabbix_client._auth_token == "auth_token_123"


@pytest.mark.asyncio
async def test_get_hosts_success(zabbix_client):
    # Mock auth mock first, then host.get
    zabbix_client._auth_token = "valid_token"

    with respx.mock(base_url="http://mock-zabbix") as respx_mock:
        respx_mock.post("/api_jsonrpc.php").mock(
            return_value=Response(
                200,
                json={
                    "jsonrpc": "2.0",
                    "result": [{"hostid": "1", "name": "Host A", "status": "0"}],
                    "id": 1,
                },
            ),
        )

        hosts = await zabbix_client.get_hosts()
        assert len(hosts) == 1
        assert hosts[0]["name"] == "Host A"


@pytest.mark.asyncio
async def test_create_host_success(zabbix_client):
    zabbix_client._auth_token = "valid_token"

    with respx.mock(base_url="http://mock-zabbix") as respx_mock:
        respx_mock.post("/api_jsonrpc.php").mock(
            return_value=Response(
                200,
                json={
                    "jsonrpc": "2.0",
                    "result": {"hostids": ["100"]},
                    "id": 1,
                },
            ),
        )

        result = await zabbix_client.create_host(
            host="new-host",
            name="New Host",
            ip_address="192.168.1.100",
            group_ids=["10"],
        )
        assert result["hostids"][0] == "100"


@pytest.mark.asyncio
async def test_api_error_handling(zabbix_client):
    zabbix_client._auth_token = "valid_token"

    with respx.mock(base_url="http://mock-zabbix") as respx_mock:
        respx_mock.post("/api_jsonrpc.php").mock(
            return_value=Response(
                200,
                json={
                    "jsonrpc": "2.0",
                    "error": {"code": -32602, "message": "Invalid params"},
                    "id": 1,
                },
            ),
        )

        with pytest.raises(ZabbixAPIError) as exc:
            await zabbix_client._call("some.method", {})
        assert exc.value.code == -32602
