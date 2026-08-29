from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.domains.observability.services.zabbix_service import (
    ZabbixClient,
    ZabbixIntegrationService,
    zabbix_service,
)


@pytest.fixture
def mock_client_call():
    with patch(
        "app.domains.observability.services.zabbix_service.ZabbixClient._call",
        new_callable=AsyncMock,
    ) as mock:
        yield mock


@pytest.fixture
def zabbix_client_instance():
    client = ZabbixClient(url="http://mock-zabbix", user="user", password="pwd")
    client._auth_token = "mock-token"
    return client


class TestZabbixClient:
    @pytest.mark.asyncio
    async def test_health_check_success(self, zabbix_client_instance, mock_client_call):
        mock_client_call.return_value = "7.0.0"

        health = await zabbix_client_instance.health_check()

        assert health["connected"] is True
        assert health["version"] == "7.0.0"
        assert health["latency_ms"] >= 0

    @pytest.mark.asyncio
    async def test_health_check_failure(self, zabbix_client_instance, mock_client_call):
        mock_client_call.side_effect = Exception("Connection refused")

        health = await zabbix_client_instance.health_check()

        assert health["connected"] is False
        assert "Connection refused" in health["error"]

    @pytest.mark.asyncio
    async def test_authenticate_success(self, zabbix_client_instance, mock_client_call):
        # Reset forced token
        zabbix_client_instance._auth_token = None
        mock_client_call.return_value = "new-token"

        with (
            patch(
                "app.domains.observability.services.zabbix_service.settings",
            ) as mock_settings,
            patch.object(zabbix_client_instance, "_load_password", return_value="pwd"),
        ):
            mock_settings.ZABBIX_USER = "user"
            token = await zabbix_client_instance.authenticate()

        assert token == "new-token"
        assert zabbix_client_instance._auth_token == "new-token"
        mock_client_call.assert_awaited_with(
            "user.login",
            {"username": "user", "password": "pwd"},
        )

    @pytest.mark.asyncio
    async def test_get_hosts_extended(self, zabbix_client_instance, mock_client_call):
        mock_client_call.return_value = [{"hostid": "1", "host": "h1"}]

        hosts = await zabbix_client_instance.get_hosts_extended(group_ids=["10"])

        assert len(hosts) == 1
        assert hosts[0]["hostid"] == "1"
        # Check params structure
        args, _kwargs = mock_client_call.call_args
        assert args[0] == "host.get"
        assert args[1]["groupids"] == ["10"]
        assert "selectInventory" in args[1]

    @pytest.mark.asyncio
    async def test_create_host_success(self, zabbix_client_instance, mock_client_call):
        mock_client_call.return_value = {"hostids": ["100"]}

        result = await zabbix_client_instance.create_host(
            host="new-host",
            name="New Host",
            ip_address="192.168.1.1",
            group_ids=["2"],
        )

        assert result["hostids"] == ["100"]

    # [DATE: 2026-08-24] [randyhartonosetiawan23@mhs.politala.ac.id]
    # CHANGE  : Cover valid protocol integer zero and non-default v3 propagation.
    # REASON  : MD5/DES were replaced by truthy defaults and ensure registration
    #           silently dropped SHA256/AES256.
    # IMPACT  : Zabbix SNMPv3 host registration regression tests.
    # REF     : NAS-SNMP-MULTIVENDOR-PROFILE-2026-08-24
    @pytest.mark.asyncio
    async def test_create_host_preserves_md5_des_protocol_zero(
        self,
        zabbix_client_instance,
        mock_client_call,
    ):
        mock_client_call.return_value = {"hostids": ["100"]}

        await zabbix_client_instance.create_host(
            host="new-host",
            name="New Host",
            ip_address="192.168.1.1",
            group_ids=["2"],
            snmp_version=3,
            snmp_security_name="observer",
            snmp_auth_protocol=0,
            snmp_auth_password="auth-secret",
            snmp_priv_protocol=0,
            snmp_priv_password="priv-secret",
        )

        method, params = mock_client_call.await_args.args
        details = params["interfaces"][0]["details"]
        assert method == "host.create"
        assert details["authprotocol"] == 0
        assert details["privprotocol"] == 0

    @pytest.mark.asyncio
    @pytest.mark.parametrize(
        ("auth_protocol", "priv_protocol", "expected_auth", "expected_priv"),
        [
            pytest.param(0, 0, 0, 0, id="md5-des-integer-zero"),
            pytest.param("SHA-256", "AES-256", 3, 3, id="named-protocols"),
        ],
    )
    async def test_ensure_host_registered_propagates_v3_protocols(
        self,
        auth_protocol,
        priv_protocol,
        expected_auth,
        expected_priv,
    ):
        service = ZabbixIntegrationService()
        service.client = MagicMock()
        service.client.get_host_by_ip = AsyncMock(return_value=None)
        service.client.get_host_groups = AsyncMock(return_value=[{"groupid": "2"}])
        service.client.create_host = AsyncMock(return_value={"hostids": ["100"]})
        nas = SimpleNamespace(
            nasname="192.168.1.1",
            shortname="edge",
            community=None,
            snmp_version="v3",
            snmp_security_name="observer",
            snmp_auth_protocol=auth_protocol,
            snmp_auth_password="auth-secret",
            snmp_priv_protocol=priv_protocol,
            snmp_priv_password="priv-secret",
        )

        with (
            patch(
                "app.domains.observability.services.zabbix_service.settings",
            ) as mock_settings,
            patch(
                "app.security.encryption.field_encryption.decrypt",
                side_effect=lambda value: value,
            ),
        ):
            mock_settings.ZABBIX_URL = "http://mock-zabbix"
            assert await service.ensure_host_registered(nas) is True

        call_kwargs = service.client.create_host.await_args.kwargs
        assert call_kwargs["snmp_auth_protocol"] == expected_auth
        assert call_kwargs["snmp_priv_protocol"] == expected_priv

    @pytest.mark.asyncio
    async def test_get_sla_report(self, zabbix_client_instance, mock_client_call):
        # Mock hosts response for SLA calculation
        mock_client_call.return_value = [
            {"hostid": "1", "available": "1"},  # Available
            {"hostid": "2", "available": "2"},  # Unavailable
            {"hostid": "3", "available": "0"},  # Unknown
        ]

        report = await zabbix_client_instance.get_sla_report(host_group_id="5")

        assert report["hosts_total"] == 3
        # Logic: sum(1 for h in hosts if h.get("available") == "1" or ...)
        assert report["hosts_available"] == 1
        assert report["hosts_unavailable"] == 2
        assert report["availability"] == 33.33

    @pytest.mark.asyncio
    async def test_get_dashboard_summary(self, zabbix_client_instance):
        # We need to mock get_hosts and get_problems since summary calls them
        # mock_client_call mocks _call, so distinct calls return distinct values?
        # Use side_effect for sequential calls

        # 1. get_hosts call (host.get)
        hosts_ret = [
            {"hostid": "1", "available": "1"},
            {"hostid": "2", "available": "2"},
        ]

        # 2. get_problems call (problem.get)
        probs_ret = [
            {"eventid": "100", "severity": "4"},
            {"eventid": "101", "severity": "2"},
        ]

        with patch.object(zabbix_client_instance, "get_hosts", return_value=hosts_ret):
            with patch.object(
                zabbix_client_instance,
                "get_problems",
                return_value=probs_ret,
            ):
                summary = await zabbix_client_instance.get_dashboard_summary()

                assert summary["hosts"]["total"] == 2
                assert summary["hosts"]["online"] == 1
                assert summary["problems"]["total"] == 2
                assert summary["problems"]["by_severity"]["high"] == 1
                assert summary["problems"]["by_severity"]["warning"] == 1


class TestZabbixIntegrationService:
    @pytest.mark.asyncio
    async def test_sync_host_rabbitmq(self):
        # Mock RabbitMQ connection AND SSL context
        with patch("aio_pika.connect_robust", new_callable=AsyncMock) as mock_connect:
            with patch("app.core.rabbitmq.get_rabbitmq_ssl_context") as mock_ssl:
                mock_ssl.return_value = MagicMock()

                # Use AsyncMock for connection (supports async with and await methods)
                mock_connection = AsyncMock()
                mock_connect.return_value = mock_connection

                # Channel + exchange (code uses channel.declare_exchange + exchange.publish)
                mock_channel = AsyncMock()
                mock_connection.channel.return_value = mock_channel

                mock_exchange = AsyncMock()
                mock_channel.declare_exchange.return_value = mock_exchange

                await zabbix_service.sync_host(nas_id=1, nas_data={"ip": "1.2.3.4"})

                # Code uses exchange.publish, not channel.default_exchange.publish
                mock_exchange.publish.assert_awaited_once()
                call_args = mock_exchange.publish.call_args
                assert call_args.kwargs["routing_key"] == "go.zabbix.sync"

    @pytest.mark.asyncio
    async def test_import_hosts_to_nas(self):
        # Mock Zabbix get_hosts_extended
        mock_hosts = [
            {
                "host": "h1",
                "name": "Host 1",
                "interfaces": [{"main": "1", "ip": "10.0.0.1"}],
                "hostid": "100",
            },
        ]

        with patch.object(
            zabbix_service.client,
            "get_hosts_extended",
            return_value=mock_hosts,
        ):
            # Mock DB and Nas model
            with (
                patch("app.db.session.async_session_factory") as mock_factory,
                patch("app.domains.radius.models.radius_models.Nas") as MockNas,
                patch("sqlalchemy.select") as mock_select,
            ):
                mock_db = AsyncMock()
                mock_factory.return_value.__aenter__.return_value = mock_db

                # Setup select return (dummy)
                mock_select.return_value = MagicMock()

                # Setup execute result for "Check if NAS exists"
                mock_result = MagicMock()
                mock_result.scalar_one_or_none.return_value = None
                mock_db.execute.return_value = mock_result

                # Setup MockNas instance
                mock_nas_instance = MagicMock()
                mock_nas_instance.id = 123
                MockNas.return_value = mock_nas_instance

                result = await zabbix_service.import_hosts_to_nas(dry_run=False)

                assert result["summary"]["imported_count"] == 1
                assert result["imported"][0]["ip"] == "10.0.0.1"
                assert result["imported"][0]["nas_id"] == 123
                mock_db.commit.assert_awaited()
