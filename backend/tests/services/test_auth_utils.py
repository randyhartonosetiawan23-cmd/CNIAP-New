"""
Tests for identity/services/auth_utils.py
Covers: IP extraction, GeoIP factory, Zero Trust provider selection.
"""

from unittest.mock import MagicMock, patch

import pytest
from fastapi import Request

from app.domains.identity.services.auth_utils import (
    GeoIPData,
    MaxMindGeoIPProvider,
    StubGeoIPProvider,
    _GeoIPProviderHolder,
    _create_geoip_provider,
    get_client_ip,
    get_geo_data_for_ip,
    get_geo_ip_provider,
    is_private_ip,
)


# ==============================================================================
# IP EXTRACTION
# ==============================================================================

class TestIpExtraction:
    def test_get_client_ip_x_forwarded_for(self):
        # 1. First IP in list
        request = MagicMock(spec=Request)
        request.headers = {"X-Forwarded-For": "1.2.3.4, 5.6.7.8"}
        assert get_client_ip(request) == "1.2.3.4"

        # 2. Single IP
        request.headers = {"X-Forwarded-For": "10.0.0.1"}
        assert get_client_ip(request) == "10.0.0.1"

    def test_get_client_ip_x_real_ip(self):
        request = MagicMock(spec=Request)
        request.headers = {"X-Real-IP": "2.2.2.2"}
        assert get_client_ip(request) == "2.2.2.2"

    def test_get_client_ip_cf_connecting_ip(self):
        request = MagicMock(spec=Request)
        request.headers = {"CF-Connecting-IP": "3.3.3.3"}
        assert get_client_ip(request) == "3.3.3.3"

    def test_get_client_ip_request_client_fallback(self):
        request = MagicMock(spec=Request)
        request.headers = {}
        request.client.host = "4.4.4.4"
        assert get_client_ip(request) == "4.4.4.4"

    def test_get_client_ip_hard_fallback(self):
        request = MagicMock(spec=Request)
        request.headers = {}
        request.client = None
        assert get_client_ip(request) == "127.0.0.1"


# ==============================================================================
# PRIVATE IP DETECTION
# ==============================================================================

class TestPrivateIpDetection:
    def test_is_private_ip_rfc1918(self):
        assert is_private_ip("10.0.0.1") is True
        assert is_private_ip("172.16.0.1") is True
        assert is_private_ip("192.168.1.1") is True

    def test_is_private_ip_loopback(self):
        assert is_private_ip("127.0.0.1") is True
        assert is_private_ip("::1") is True

    def test_is_private_ip_public(self):
        assert is_private_ip("8.8.8.8") is False
        assert is_private_ip("1.1.1.1") is False

    def test_is_private_ip_invalid(self):
        # Invalid IP should return True (to skip GeoIP lookup)
        assert is_private_ip("not-an-ip") is True


# ==============================================================================
# GEOIP PROVIDER FACTORY
# ==============================================================================

class TestGeoIpFactory:
    @patch("app.core.config.settings.GEOIP_PROVIDER", "stub")
    @patch("app.core.config.settings.ENVIRONMENT", "development")
    def test_create_geoip_provider_stub_dev(self):
        provider = _create_geoip_provider()
        assert isinstance(provider, StubGeoIPProvider)

    @patch("app.core.config.settings.GEOIP_PROVIDER", "stub")
    @patch("app.core.config.settings.ENVIRONMENT", "production")
    def test_create_geoip_provider_stub_prod_fails_to_maxmind(self):
        # In production, stub should fail back to MaxMind
        provider = _create_geoip_provider()
        assert isinstance(provider, MaxMindGeoIPProvider)

    @patch("app.core.config.settings.GEOIP_PROVIDER", "maxmind")
    def test_create_geoip_provider_maxmind(self):
        provider = _create_geoip_provider()
        assert isinstance(provider, MaxMindGeoIPProvider)

    @patch("app.core.config.settings.GEOIP_PROVIDER", "unknown")
    def test_create_geoip_provider_fallback(self):
        provider = _create_geoip_provider()
        assert isinstance(provider, MaxMindGeoIPProvider)


# ==============================================================================
# GEOIP LOOKUP
# ==============================================================================

@pytest.mark.asyncio
async def test_get_geo_data_for_ip_stub():
    _GeoIPProviderHolder.reset()
    with patch("app.core.config.settings.GEOIP_PROVIDER", "stub"), \
         patch("app.core.config.settings.ENVIRONMENT", "development"):
        data = await get_geo_data_for_ip("8.8.8.8")
        assert data.country_code == "ID"
        assert "Indonesia" in data.country_name

@pytest.mark.asyncio
async def test_maxmind_provider_delegation():
    provider = MaxMindGeoIPProvider()
    mock_geoip_svc = MagicMock()
    mock_result = MagicMock()
    mock_result.country_code = "US"
    mock_result.country_name = "United States"
    mock_result.region = "California"
    mock_result.city = "Mountain View"
    mock_result.asn = 15169
    mock_result.asn_org = "Google LLC"
    mock_result.latitude = 37.0
    mock_result.longitude = -122.0
    mock_result.is_vpn = False
    mock_result.is_proxy = False
    mock_result.is_tor = False
    
    mock_geoip_svc.lookup.return_value = mock_result
    
    with patch("app.domains.policy.services.geoip_service.geoip_service", mock_geoip_svc):
        data = await provider.lookup("8.8.8.8")
        assert data.country_code == "US"
        assert data.city_name == "Mountain View"
        assert data.asn == "15169"
        assert data.isp == "Google LLC"
