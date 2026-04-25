from typing import TYPE_CHECKING
from unittest.mock import AsyncMock, patch

import pytest
from app.domains.radius.models.coa_audit import CoAAudit, CoAStatus
from app.domains.radius.services.radius_coa_service import radius_coa_service
from pydantic import SecretStr
from sqlmodel import select

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession


@pytest.fixture
async def mock_rabbitmq():
    with patch(
        "app.domains.radius.services.radius_coa_service.rabbitmq_publisher",
    ) as mock:
        mock.publish = AsyncMock(return_value=True)
        yield mock


class TestRadiusCoAService:
    @pytest.mark.asyncio
    async def test_send_coa_request_audit_success(
        self,
        db_session: AsyncSession,
        mock_rabbitmq,
    ):
        # Setup
        nas_ip = "192.168.1.1"
        secret = SecretStr("nas_secret_1234567890")
        username = "test_user"
        task_id = "test-task"

        # Action
        success = await radius_coa_service.send_coa_request_async(
            nas_ip=nas_ip,
            secret=secret,
            task_id=task_id,
            username=username,
            session=db_session,
            request_type="disconnect",
        )

        # Assertions
        assert success is True

        # Verify Audit Log (Status: SENT)
        stmt = select(CoAAudit).where(CoAAudit.username == username)
        audit = (await db_session.execute(stmt)).scalars().first()

        assert audit is not None
        assert audit.nas_ip == nas_ip
        assert audit.status == CoAStatus.SENT
        assert audit.request_type == "disconnect"

        # Simulate Go Engine feedback
        await radius_coa_service.update_request_outcome(
            session=db_session,
            request_id=task_id,
            outcome="ack",
            latency_ms=150.5,
        )

        # Re-verify
        await db_session.refresh(audit)
        assert audit.status == CoAStatus.SUCCESS
        assert audit.latency_ms == 150.5

    @pytest.mark.asyncio
    async def test_send_disconnect_request_audit(
        self,
        db_session: AsyncSession,
        mock_rabbitmq,
    ):
        # Setup
        nas_ip = "192.168.1.2"
        secret = SecretStr("nas_secret_1234567890")
        username = "disco_user"

        # Action
        success = await radius_coa_service.send_disconnect_request(
            nas_ip=nas_ip,
            secret=secret,
            username=username,
            session=db_session,
        )

        # Assertions
        assert success is True

        # Verify Audit Log
        stmt = select(CoAAudit).where(CoAAudit.username == username)
        audit = (await db_session.execute(stmt)).scalars().first()

        assert audit is not None
        assert audit.request_type == "disconnect"
        assert audit.status == CoAStatus.SENT

    @pytest.mark.asyncio
    async def test_change_bandwidth_audit(
        self,
        db_session: AsyncSession,
        mock_rabbitmq,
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
            session=db_session,
        )

        # Assertions
        assert success is True

        # Verify Audit Log
        stmt = select(CoAAudit).where(CoAAudit.username == username)
        audit = (await db_session.execute(stmt)).scalars().first()

        assert audit is not None
        assert audit.request_type == "change_bandwidth"
        # Check if 5000k/10000k is in any of the attributes value
        found = False
        for attr in audit.attributes.get("list", []):
            if attr.get("value") == "5000k/10000k":
                found = True
                break
        assert found is True
