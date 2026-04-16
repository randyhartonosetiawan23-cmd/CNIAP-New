import json

import pytest
import respx
from app.services.webhook_service import WebhookService
from httpx import ConnectError, Response


@pytest.fixture
def service():
    return WebhookService()


@pytest.mark.asyncio
async def test_send_success(service):
    url = "https://example.com/webhook"
    payload = {"message": "hello"}

    async with respx.mock(base_url="https://example.com") as respx_mock:
        respx_mock.post("/webhook").mock(return_value=Response(200))

        result = await service.send(url, payload)
        assert result is True
        assert respx_mock.calls.call_count == 1


@pytest.mark.asyncio
async def test_send_failure_400(service):
    url = "https://example.com/webhook"

    async with respx.mock(base_url="https://example.com") as respx_mock:
        respx_mock.post("/webhook").mock(return_value=Response(400, text="Bad Request"))

        result = await service.send(url, {"data": "bad"})
        assert result is False


@pytest.mark.asyncio
async def test_send_network_error(service):
    url = "https://example.com/webhook"

    async with respx.mock(base_url="https://example.com") as respx_mock:
        respx_mock.post("/webhook").mock(side_effect=ConnectError)

        result = await service.send(url, {"data": "test"})
        assert result is False


@pytest.mark.asyncio
async def test_send_no_url(service):
    assert await service.send("", {}) is False


@pytest.mark.asyncio
async def test_send_alert(service):
    url = "https://example.com/alert"

    async with respx.mock(base_url="https://example.com") as respx_mock:
        route = respx_mock.post("/alert").mock(return_value=Response(200))

        result = await service.send_alert(
            url=url,
            event_type="security_breach",
            title="Warning",
            severity="high",
            host="server-1",
            details={"ip": "1.2.3.4"},
        )

        assert result is True
        assert route.called
        # Check payload
        request = route.calls[0].request
        import json

        body = json.loads(request.content)
        assert body["event_type"] == "security_breach"
        assert body["alert"]["severity"] == "high"
        assert body["alert"]["host"] == "server-1"
        assert body["source"] == "CNIAP-Enterprise"


@pytest.mark.asyncio
async def test_send_quota_event(service):
    url = "https://example.com/quota"

    async with respx.mock(base_url="https://example.com") as respx_mock:
        route = respx_mock.post("/quota").mock(return_value=Response(200))

        result = await service.send_quota_event(
            url=url,
            username="user1",
            usage_bytes=100,
            limit_bytes=200,
            percent=50.0,
        )

        assert result is True
        body = json.loads(route.calls[0].request.content)
        assert body["event_type"] == "quota_warning"
        assert body["user"]["username"] == "user1"
        assert body["user"]["percent"] == 50.0
