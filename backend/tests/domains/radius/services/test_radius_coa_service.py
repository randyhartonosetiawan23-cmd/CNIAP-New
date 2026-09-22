# ============================================================
# CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-08-30] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Make CoA audit integration identities unique per test execution.
# REASON      : Durable dispatch idempotency is intentionally enforced by a
#               persistent unique index, while these tests run against a shared
#               DEV database through a dedicated audit session.
# RISK        : Static test identities can collide with rows left by an earlier
#               run and make an otherwise valid dispatch appear duplicated.
# MITIGATION  : Generate isolated test usernames here; deterministic idempotency
#               behavior remains covered by test_coa_idempotency.py.
# TESTING     : Reproduce the prior duplicate-key failure, then rerun the focused
#               CoA tests and the complete radius service test package.
# APPROVAL    : Pending repository review.
# REF         : CNIAP-TEST-COA-IDEMPOTENCY-ISOLATION-2026-08-30
# ============================================================

from collections.abc import AsyncGenerator
from typing import TYPE_CHECKING
from unittest.mock import patch
from uuid import uuid4

import pytest
import pytest_asyncio
from app.domains.radius.models.coa_audit import CoAAudit, CoAStatus
from app.domains.radius.services.radius_coa_service import radius_coa_service
from pydantic import SecretStr
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncEngine
from sqlmodel import select

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession


@pytest.fixture
async def mock_rabbitmq():
    with patch(
        "app.domains.radius.services.radius_coa_service.send_to_go_engine",
    ) as mock:
        mock.return_value = True
        yield mock


@pytest_asyncio.fixture
async def coa_test_usernames(
    db_engine: AsyncEngine,
) -> AsyncGenerator[set[str]]:
    """Remove audit rows created through the service's dedicated DB session."""
    usernames: set[str] = set()
    yield usernames

    if not usernames or db_engine is None:
        return

    async with db_engine.begin() as connection:
        await connection.execute(
            delete(CoAAudit).where(CoAAudit.username.in_(usernames)),
        )


class TestRadiusCoAService:
    @pytest.mark.asyncio
    async def test_send_coa_request_audit_success(
        self,
        coa_test_usernames: set[str],
        db_session: AsyncSession,
        mock_rabbitmq,
    ):
        # Setup
        nas_ip = "192.168.1.1"
        secret = SecretStr("nas_secret_1234567890")
        username = f"test_user_{uuid4().hex}"
        task_id = f"test-task-{uuid4().hex}"
        coa_test_usernames.add(username)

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
        coa_test_usernames: set[str],
        db_session: AsyncSession,
        mock_rabbitmq,
    ):
        # Setup
        nas_ip = "192.168.1.2"
        secret = SecretStr("nas_secret_1234567890")
        username = f"disco_user_{uuid4().hex}"
        coa_test_usernames.add(username)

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
        coa_test_usernames: set[str],
        db_session: AsyncSession,
        mock_rabbitmq,
    ):
        # Setup
        nas_ip = "192.168.1.3"
        secret = SecretStr("nas_secret_1234567890")
        username = f"bw_user_{uuid4().hex}"
        coa_test_usernames.add(username)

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
