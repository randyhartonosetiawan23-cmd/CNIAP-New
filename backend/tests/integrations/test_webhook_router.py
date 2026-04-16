from unittest import mock

import pytest
from app.integrations.router import router
from fastapi.testclient import TestClient


@pytest.fixture
def client():
    from fastapi import FastAPI

    app = FastAPI()
    app.include_router(router)
    return TestClient(app)


def test_receive_webhook_zabbix(client):
    """Test generic webhook receiver for Zabbix source."""
    payload = {"host": "test-host", "value": "1"}

    # We expect log call, verification is mostly about 202 status and valid path
    with mock.patch("app.integrations.router.logger") as mock_logger:
        resp = client.post(
            "/webhook/zabbix",
            json=payload,
            headers={"X-Webhook-Secret": "secret"},
        )

        assert resp.status_code == 202
        assert resp.json() == {"status": "received", "source": "zabbix"}
        mock_logger.info.assert_called()


def test_receive_webhook_unknown(client):
    """Test generic webhook receiver for unknown source."""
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
