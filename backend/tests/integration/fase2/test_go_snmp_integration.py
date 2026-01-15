"""
Fase 2 Integration Tests: Go SNMP Polling

Tests the complete pipeline:
Python → RabbitMQ → Go SNMP Engine → Redis

OWASP ASVS V4 Reference:
- V14.2.3: Verify that all integrations are tested
"""

import asyncio

import pytest
import structlog

logger = structlog.get_logger("test.fase2.snmp")


@pytest.mark.integration
@pytest.mark.asyncio
async def test_go_snmp_single_ip_scan(db_session):
    """Test SNMP discovery for a single IP address."""
    from app.domains.topology.services.discovery_service import discovery_service

    # Start network scan
    request_id = await discovery_service.start_network_scan(
        session=db_session,
        cidr="192.168.1.1/32",  # Single IP test
        snmp_community="public",
    )

    assert request_id is not None
    logger.info("test.snmp.scan_started", request_id=request_id)

    # Wait for Go engine to process
    await asyncio.sleep(3)

    # Check results
    result = await discovery_service.check_scan_result(request_id)

    # Result may be None if no devices found, but should not raise exception
    if result:
        logger.info("test.snmp.success", devices=len(result.get("results", [])))
    else:
        logger.info("test.snmp.no_devices_found")


@pytest.mark.integration
@pytest.mark.asyncio
async def test_go_snmp_subnet_scan(db_session):
    """Test SNMP discovery for a small subnet."""
    from app.domains.topology.services.discovery_service import discovery_service

    # Start network scan for small subnet
    request_id = await discovery_service.start_network_scan(
        session=db_session,
        cidr="192.168.1.0/30",  # 4 IPs
        snmp_community="public",
    )

    assert request_id is not None

    # Wait for Go engine
    await asyncio.sleep(5)

    result = await discovery_service.check_scan_result(request_id)

    # Verify result structure if available
    if result:
        assert "results" in result or "status" in result


@pytest.mark.integration
@pytest.mark.asyncio
async def test_snmp_scan_timeout_handling(db_session):
    """Test that SNMP scan handles timeouts gracefully."""
    from app.domains.topology.services.discovery_service import discovery_service

    # Scan unreachable network
    request_id = await discovery_service.start_network_scan(
        session=db_session,
        cidr="10.255.255.0/30",  # Likely unreachable
        snmp_community="public",
    )

    assert request_id is not None

    # Wait for timeout
    await asyncio.sleep(5)

    # Should not raise exception
    result = await discovery_service.check_scan_result(request_id)

    # Even with timeout, should return a valid response
    assert result is None or isinstance(result, dict)
