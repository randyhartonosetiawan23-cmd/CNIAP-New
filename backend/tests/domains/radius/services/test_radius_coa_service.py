import pytest
from unittest.mock import AsyncMock, patch
from datetime import datetime, UTC
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select
from pydantic import SecretStr

from app.domains.radius.services.radius_coa_service import radius_coa_service
from app.domains.radius.models.coa_audit import CoAAudit, CoAStatus

@pytest.fixture
async def mock_rabbitmq():
    with patch("app.domains.radius.services.radius_coa_service.rabbitmq_publisher") as mock:
        mock.publish = AsyncMock(return_value=True)
        yield mock

class TestRadiusCoAService:
    @pytest.mark.asyncio
    async def test_send_coa_request_audit_success(
        self, db_session: AsyncSession, mock_rabbitmq
    ):
        # Setup
        nas_ip = "192.168.1.1"
        secret = SecretStr("nas_secret_1234567890")
        username = "test_user"
        
        # Action
        success = await radius_coa_service.send_coa_request_async(
            nas_ip=nas_ip,
            secret=secret,
            task_id="test-task",
            username=username,
            session=db_session
        )
        
        # Assertions
        assert success is True
        
        # Verify Audit Log
        stmt = select(CoAAudit).where(CoAAudit.username == username)
        audit = (await db_session.execute(stmt)).scalars().first()
        
        assert audit is not None
        assert audit.nas_ip == nas_ip
        assert audit.status == CoAStatus.SUCCESS
        assert audit.action == "disconnect"
        assert audit.latency_ms > 0

    @pytest.mark.asyncio
    async def test_send_disconnect_request_audit_failure(
        self, db_session: AsyncSession, mock_radius_coa_client
    ):
        # Setup failure
        mock_radius_coa_client.send_coa_request.return_value = False
        nas_ip = "192.168.1.2"
        secret = SecretStr("nas_secret_1234567890")
        username = "fail_user"
        
        # Action
        success = await radius_coa_service.send_disconnect_request(
            nas_ip=nas_ip,
            secret=secret,
            username=username,
            session=db_session
        )
        
        # Assertions
        assert success is False
        
        # Verify Audit Log
        stmt = select(CoAAudit).where(CoAAudit.username == username)
        audit = (await db_session.execute(stmt)).scalars().first()
        
        assert audit is not None
        assert audit.status == CoAStatus.FAILED
        assert audit.error_message == "CoA request failed or timed out"

    @pytest.mark.asyncio
    async def test_change_bandwidth_audit(
        self, db_session: AsyncSession, mock_radius_coa_client
    ):
        # Setup
        nas_ip = "192.168.1.3"
        secret = SecretStr("nas_secret_1234567890")
        username = "bw_user"
        
        # Action
        success = await radius_coa_service.change_bandwidth(
            nas_ip=nas_ip,
            secret=secret,
            username=username,
            max_down_kbps=10000,
            max_up_kbps=5000,
            session=db_session
        )
        
        # Assertions
        assert success is True
        
        # Verify Audit Log
        stmt = select(CoAAudit).where(CoAAudit.username == username)
        audit = (await db_session.execute(stmt)).scalars().first()
        
        assert audit is not None
        assert audit.action == "change_bandwidth"
        assert "max_down_kbps=10000" in audit.extra_data
