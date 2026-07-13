from unittest import mock

import pytest
from pydantic import SecretStr
from app.integrations.router import router
from fastapi.testclient import TestClient


@pytest.fixture
def client():
    from fastapi import FastAPI

    app = FastAPI()
    app.include_router(router)
    return TestClient(app)


def test_receive_webhook_zabbix(client):
    payload = {"host": "test-host", "value": "1"}

    with (
        mock.patch("app.integrations.router.logger") as mock_logger,
        mock.patch("app.integrations.router.settings") as mock_settings,
    ):
        mock_settings.ZABBIX_WEBHOOK_SECRET = SecretStr("test_webhook_secret_123")
        mock_settings.WEBHOOK_SECRET = None
        resp = client.post(
            "/webhook/zabbix",
            json=payload,
            headers={"X-Webhook-Secret": "test_webhook_secret_123"},
        )

        assert resp.status_code == 202
        assert resp.json() == {"status": "received", "source": "zabbix"}
        mock_logger.info.assert_called()


def test_receive_webhook_zabbix_rejects_bad_secret(client):
    with mock.patch("app.integrations.router.settings") as mock_settings:
        mock_settings.ZABBIX_WEBHOOK_SECRET = SecretStr("real_secret")
        mock_settings.WEBHOOK_SECRET = None
        resp = client.post(
            "/webhook/zabbix",
            json={"host": "test-host", "value": "1"},
            headers={"X-Webhook-Secret": "wrong_secret"},
        )
        assert resp.status_code == 401


def test_receive_webhook_unknown(client):
    with mock.patch("app.integrations.router.logger") as mock_logger:
        resp = client.post(
            "/webhook/unknown_vendor",
            json={"data": "test"},
        )

        assert resp.status_code == 202
        mock_logger.warning.assert_called_with(
            "webhook.unknown_source",
            source="unknown_vendor",
            event=None,
        )