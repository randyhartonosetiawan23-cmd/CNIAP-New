"""
Topology Discovery Endpoint Tests

Tests router endpoints and service methods for network discovery.

OWASP ASVS V4 Reference:
- V4.1.1: Access control enforcement
- V14.2.3: Integration validation
"""

import pytest


class TestDiscoveryImports:
    """Test that all discovery-related imports work correctly."""

    def test_router_import(self):
        """Test router imports successfully."""
        from app.domains.topology.router import router

        assert router is not None

    def test_schema_imports(self):
        """Test discovery schema imports."""
        from app.domains.topology.schemas.discovery import (
            DevicePromoteRequest,
            DiscoveryScanRequest,
            DiscoveryScanResponse,
            DiscoveryScanResult,
            SNMPDeviceInfo,
        )

        assert DiscoveryScanRequest is not None
        assert DiscoveryScanResponse is not None
        assert DiscoveryScanResult is not None
        assert SNMPDeviceInfo is not None
        assert DevicePromoteRequest is not None

    def test_service_import(self):
        """Test discovery service imports."""
        from app.domains.topology.services.discovery_service import discovery_service

        assert discovery_service is not None


class TestDiscoveryRoutes:
    """Test discovery router endpoint configuration."""

    def test_router_has_discovery_routes(self):
        """Verify required discovery routes are configured."""
        from app.domains.topology.router import router

        routes = [route.path for route in router.routes]

        required_routes = [
            "/discovery/scan",
            "/discovery/scan/{request_id}",
            "/discovery/promote",
        ]

        for route in required_routes:
            assert route in routes, f"Missing route: {route}"


class TestDiscoveryServiceMethods:
    """Test discovery service method availability."""

    def test_service_has_required_methods(self):
        """Verify service has all required methods."""
        from app.domains.topology.services.discovery_service import discovery_service

        required_methods = [
            "start_network_scan",
            "check_scan_result",
            "process_discovery_results",
            "promote_to_nas",
        ]

        for method in required_methods:
            assert hasattr(discovery_service, method), f"Missing method: {method}"

    def test_start_network_scan_is_async(self):
        """Verify start_network_scan is an async method."""
        import asyncio

        from app.domains.topology.services.discovery_service import discovery_service

        method = discovery_service.start_network_scan
        assert asyncio.iscoroutinefunction(method)

    def test_check_scan_result_is_async(self):
        """Verify check_scan_result is an async method."""
        import asyncio

        from app.domains.topology.services.discovery_service import discovery_service

        method = discovery_service.check_scan_result
        assert asyncio.iscoroutinefunction(method)


@pytest.mark.asyncio
async def test_discovery_service_initialization():
    """Test discovery service initializes correctly."""
    from app.domains.topology.services.discovery_service import (
        DiscoveryService,
        discovery_service,
    )

    assert isinstance(discovery_service, DiscoveryService)
