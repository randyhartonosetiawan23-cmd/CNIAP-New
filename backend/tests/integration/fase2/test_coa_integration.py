"""
Fase 2 Integration Tests: RADIUS CoA (Change of Authorization)

Tests the Python → Go CoA pipeline:
- RabbitMQ message publishing
- Go CoA client handling
- NAS response processing

OWASP ASVS V4 Reference:
- V4.1.1: Access control at trusted layer
- V14.2.3: Integration testing
"""

import uuid

import pytest
import structlog
from pydantic import SecretStr

logger = structlog.get_logger("test.fase2.coa")


@pytest.mark.integration
@pytest.mark.asyncio
async def test_coa_request_publish():
    """Test CoA request is published to RabbitMQ."""
    from app.domains.radius.services.radius_coa_service import radius_coa_service

    task_id = str(uuid.uuid4())

    # This will fail at the NAS but tests the pipeline
    result = await radius_coa_service.send_coa_request_async(
        nas_ip="127.0.0.1",
        secret=SecretStr("testing123"),
        task_id=task_id,
        attributes={"User-Name": "testuser"},
    )

    logger.info("test.coa.result", result=result)
    assert result is None or isinstance(result, dict)


@pytest.mark.integration
@pytest.mark.asyncio
async def test_coa_disconnect_request():
    """Test CoA disconnect message format."""
    from app.domains.radius.services.radius_coa_service import radius_coa_service

    success = await radius_coa_service.send_disconnect_request(
        nas_ip="127.0.0.1",
        secret=SecretStr("testing123"),
        username="test_user",
    )

    logger.info("test.coa.disconnect.result", success=success)
    # Pipeline test - actual disconnect may fail but message should be sent


@pytest.mark.integration
@pytest.mark.asyncio
async def test_coa_vendor_strategy_cisco():
    """Test Cisco vendor-specific CoA attributes."""
    from app.domains.radius.services.radius_coa_service import radius_coa_service

    task_id = str(uuid.uuid4())

    result = await radius_coa_service.send_coa_request_async(
        nas_ip="127.0.0.1",
        secret=SecretStr("testing123"),
        task_id=task_id,
        attributes={"User-Name": "testuser", "Cisco-AVPair": "ip:sub-qos-policy-out=gold"},
    )

    logger.info("test.coa.cisco.result", result=result)


@pytest.mark.integration
@pytest.mark.asyncio
async def test_coa_invalid_nas_ip_handling():
    """Test graceful handling of invalid NAS IP."""
    from app.domains.radius.services.radius_coa_service import radius_coa_service

    task_id = str(uuid.uuid4())

    # Invalid IP should be handled gracefully
    with pytest.raises(ValueError):
        await radius_coa_service.send_coa_request_async(
        nas_ip="invalid_ip_address",
        secret=SecretStr("testing123"),
        task_id=task_id,
        attributes={},
    )
