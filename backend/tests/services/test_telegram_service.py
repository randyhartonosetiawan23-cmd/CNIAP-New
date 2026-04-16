import json
from unittest.mock import patch

import pytest
import respx
from app.services.telegram_service import TelegramService
from httpx import ConnectError, Response


@pytest.fixture
def mock_settings():
    with patch("app.services.telegram_service.settings") as mock_settings:
        mock_settings.TELEGRAM_BOT_TOKEN = "123:ABC"
        mock_settings.TELEGRAM_DEFAULT_CHAT_ID = "999"
        yield mock_settings


@pytest.fixture
def service(mock_settings):
    return TelegramService()


def test_is_configured(service):
    assert service.is_configured is True


def test_is_not_configured():
    with patch("app.services.telegram_service.settings") as mock_settings:
        mock_settings.TELEGRAM_BOT_TOKEN = None
        mock_settings.TELEGRAM_DEFAULT_CHAT_ID = None
        svc = TelegramService()
        assert svc.is_configured is False


@pytest.mark.asyncio
async def test_send_message_success(service):
    async with respx.mock(base_url="https://api.telegram.org") as respx_mock:
        route = respx_mock.post("/bot123:ABC/sendMessage").mock(
            return_value=Response(200),
        )

        result = await service.send_message("Hello")
        assert result is True
        assert route.called
        import json

        body = json.loads(route.calls[0].request.content)
        assert body["text"] == "Hello"
        assert body["chat_id"] == "999"


@pytest.mark.asyncio
async def test_send_message_failure(service):
    async with respx.mock(base_url="https://api.telegram.org") as respx_mock:
        respx_mock.post("/bot123:ABC/sendMessage").mock(return_value=Response(400))
        assert await service.send_message("Hello") is False


@pytest.mark.asyncio
async def test_send_message_exception(service):
    async with respx.mock(base_url="https://api.telegram.org") as respx_mock:
        respx_mock.post("/bot123:ABC/sendMessage").mock(side_effect=ConnectError)
        assert await service.send_message("Hello") is False


@pytest.mark.asyncio
async def test_send_message_not_configured():
    with patch("app.services.telegram_service.settings") as mock_settings:
        mock_settings.TELEGRAM_BOT_TOKEN = None
        mock_settings.TELEGRAM_DEFAULT_CHAT_ID = None
        svc = TelegramService()
        assert await svc.send_message("Hello") is False


@pytest.mark.asyncio
async def test_send_alert(service):
    async with respx.mock(base_url="https://api.telegram.org") as respx_mock:
        route = respx_mock.post("/bot123:ABC/sendMessage").mock(
            return_value=Response(200),
        )

        result = await service.send_alert(
            title="Fire",
            severity="critical",
            host="server-1",
            details={"temp": "100C"},
        )
        assert result is True
        import json

        body = json.loads(route.calls[0].request.content)
        assert "🔴" in body["text"]
        assert "server-1" in body["text"]
        assert "100C" in body["text"]


@pytest.mark.asyncio
async def test_send_quota_warning(service):
    async with respx.mock(base_url="https://api.telegram.org") as respx_mock:
        route = respx_mock.post("/bot123:ABC/sendMessage").mock(
            return_value=Response(200),
        )

        result = await service.send_quota_warning(
            username="user1",
            usage_mb=900,
            limit_mb=1000,
            percent=90.0,
        )
        assert result is True
        body = json.loads(route.calls[0].request.content)
        assert "Quota Warning" in body["text"]
        assert "user1" in body["text"]
