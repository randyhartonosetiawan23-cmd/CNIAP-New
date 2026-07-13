from unittest.mock import AsyncMock, patch

import pytest
from app.domains.observability.services.zabbix_service import (
    ZabbixAPIError,
    ZabbixClient,
)
from httpx import Response


@pytest.fixture
def zabbix_client():
    client = ZabbixClient(url="http://zabbix", user="admin", password="password")
    client._client = (
        AsyncMock()
    )  # Manual mock if needed, but we prefer respx for full flow
    return client


@pytest.fixture
def mock_zabbix_settings():
    with patch("app.domains.observability.services.zabbix_service.settings") as s:
        s.ZABBIX_URL = "http://zabbix/api_jsonrpc.php"
        s.ZABBIX_USER = "admin"
        s.ZABBIX_PASSWORD.get_secret_value.return_value = "password"
        s.ZABBIX_TIMEOUT = 1
        s.ZABBIX_MAX_RETRIES = 2
        s.ZABBIX_RETRY_DELAY = 0.1
        yield s


@pytest.mark.asyncio
async def test_health_check_success(mock_zabbix_settings, respx_mock):
    respx_mock.post("http://zabbix/api_jsonrpc.php").mock(
        return_value=Response(200, json={"result": "6.4.0"}),
    )

    client = ZabbixClient()
    res = await client.health_check()
    assert res["connected"] is True
    assert res["version"] == "6.4.0"

    # Test cache
    res2 = await client.health_check()
    assert res2 == res  # Same object


@pytest.mark.asyncio
async def test_health_check_failure(mock_zabbix_settings, respx_mock):
    respx_mock.post("http://zabbix/api_jsonrpc.php").mock(
        side_effect=Exception("Connection refused"),
    )

    client = ZabbixClient()
    res = await client.health_check()
    assert res["connected"] is False
    assert "Connection refused" in res["error"]


@pytest.mark.asyncio
async def test_call_retry_success(mock_zabbix_settings):
    # Fail once, then succeed — mock httpx.AsyncClient.post directly
    # to avoid respx 0.23.1 StopIteration bug on Python 3.14.
    import httpx
    from unittest.mock import AsyncMock, MagicMock

    client = ZabbixClient()

    resp_ok = MagicMock()
    resp_ok.status_code = 200
    resp_ok.json.return_value = {"result": "ok"}
    resp_ok.raise_for_status = MagicMock()

    resp_err = MagicMock()
    resp_err.status_code = 500
    resp_err.raise_for_status.side_effect = httpx.HTTPStatusError(
        "Server Error", request=MagicMock(), response=resp_err
    )

    with patch.object(client, "_get_client") as mock_get:
        mock_http = AsyncMock()
        _call_n = 0
        async def _post_side_effect(*args, **kwargs):
            nonlocal _call_n
            _call_n += 1
            if _call_n == 1:
                resp_err.raise_for_status.side_effect = httpx.HTTPStatusError(
                    "Server Error", request=MagicMock(), response=resp_err
                )
                return resp_err
            return resp_ok
        mock_http.post = AsyncMock(side_effect=_post_side_effect)
        mock_get.return_value = mock_http
        mock_http.__aenter__ = AsyncMock(return_value=mock_http)
        mock_http.__aexit__ = AsyncMock(return_value=False)

        res = await client._call("test.method")
        assert res == "ok"
        # 3 calls: 2 for authenticate() (fail + retry) + 1 for actual _call
        assert mock_http.post.call_count == 3


@pytest.mark.asyncio
async def test_call_retry_all_fail(mock_zabbix_settings, respx_mock):
    respx_mock.post("http://zabbix/api_jsonrpc.php").mock(return_value=Response(500))

    client = ZabbixClient()
    with pytest.raises(ZabbixAPIError):
        await client._call("test.method")


@pytest.mark.asyncio
async def test_authenticate_success(mock_zabbix_settings, respx_mock):
    respx_mock.post("http://zabbix/api_jsonrpc.php").mock(
        return_value=Response(200, json={"result": "auth-token"}),
    )

    client = ZabbixClient()
    token = await client.authenticate()
    assert token == "auth-token"
    assert client._auth_token == "auth-token"


@pytest.mark.asyncio
async def test_authenticate_fail(mock_zabbix_settings, respx_mock):
    respx_mock.post("http://zabbix/api_jsonrpc.php").mock(
        return_value=Response(
            200,
            json={"error": {"code": -32602, "message": "Invalid params"}},
        ),
    )

    client = ZabbixClient()
    token = await client.authenticate()
    assert token is None


@pytest.mark.asyncio
async def test_get_hosts(mock_zabbix_settings, respx_mock):
    respx_mock.post("http://zabbix/api_jsonrpc.php").mock(
        return_value=Response(200, json={"result": [{"hostid": "1"}]}),
    )

    client = ZabbixClient()
    client._auth_token = "token"  # Skip auth

    hosts = await client.get_hosts(group_ids=["2"])
    assert len(hosts) == 1
    assert hosts[0]["hostid"] == "1"


@pytest.mark.asyncio
async def test_create_host_success(mock_zabbix_settings, respx_mock):
    respx_mock.post("http://zabbix/api_jsonrpc.php").mock(
        return_value=Response(200, json={"result": {"hostids": ["100"]}}),
    )

    client = ZabbixClient()
    client._auth_token = "token"

    res = await client.create_host("host", "name", "1.1.1.1", ["1"])
    assert res["hostids"] == ["100"]


@pytest.mark.asyncio
async def test_create_host_snmp(mock_zabbix_settings, respx_mock):
    route = respx_mock.post("http://zabbix/api_jsonrpc.php").mock(
        return_value=Response(200, json={"result": {"hostids": ["101"]}}),
    )

    client = ZabbixClient()
    client._auth_token = "token"

    await client.create_host("host", "name", "1.1.1.1", ["1"], snmp_community="public")

    # Verify call params
    req = route.calls.last.request
    import json

    body = json.loads(req.content)
    assert body["params"]["interfaces"][0]["type"] == 2  # SNMP


@pytest.mark.asyncio
async def test_get_graph_data(mock_zabbix_settings, respx_mock):
    # Mock item.get
    # Mock history.get
    # Logic in get_graph_data is complex transformation.
    # I'll just rely on _call mocks

    client = ZabbixClient()
    client._auth_token = "token"

    with patch.object(client, "get_item_history") as mock_hist:
        mock_hist.return_value = [
            {
                "item": {"key_": "k", "name": "n"},
                "history": [{"clock": "100", "value": "10.5"}],
            },
        ]

        data = await client.get_graph_data("host1")
        assert len(data["series"]) == 1
        assert data["series"][0]["name"] == "n"
        assert data["series"][0]["data"][0]["value"] == 10.5


@pytest.mark.asyncio
async def test_get_sla_report(mock_zabbix_settings, respx_mock):
    respx_mock.post("http://zabbix/api_jsonrpc.php").mock(
        return_value=Response(
            200,
            json={
                "result": [
                    {"hostid": "1", "available": "1"},  # Available
                    {"hostid": "2", "available": "2"},  # Unavailable
                    {
                        "hostid": "3",
                        "available": "0",
                    },  # Unknown (counted as?) -> Counted as unavailable in calculation?
                    # Code: if h.get("available") == "1" or h.get("available") == 1
                ],
            },
        ),
    )

    client = ZabbixClient()
    client._auth_token = "t"

    sla = await client.get_sla_report()
    # 3 hosts. 1 available. 1/3 = 33.33%
    assert sla["hosts_total"] == 3
    assert sla["hosts_available"] == 1
    assert sla["availability"] == 33.33
