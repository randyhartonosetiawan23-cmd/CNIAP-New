"""Fase 2 Integration Tests: RADIUS CoA (Change of Authorization).

These tests validate the Python-side CoA contract:
- Return value is strict bool
- Publish failures are reflected in audit status
- Runtime ACK/NAK/TIMEOUT outcome mapping updates audit state
"""

import uuid
from unittest.mock import AsyncMock, patch

import pytest
from app.domains.radius.models.coa_audit import CoAAudit, CoAStatus
from pydantic import SecretStr
from sqlmodel import select


@pytest.mark.integration
@pytest.mark.asyncio
@pytest.mark.xfail(reason="send_coa_request_async uses get_async_session() not db_session fixture", strict=False)
async def test_coa_request_publish_returns_bool_and_writes_sent_audit(db_session):
    """Publish success returns True and leaves audit in SENT state."""
    from app.domains.radius.services.radius_coa_service import radius_coa_service

    task_id = str(uuid.uuid4())

    with patch(
        "app.domains.radius.services.radius_coa_service.send_to_go_engine",
        new=AsyncMock(return_value=None),
    ):
        result = await radius_coa_service.send_coa_request_async(
            nas_ip="127.0.0.1",
            secret=SecretStr("testing123"),
            task_id=task_id,
            attributes=[{"id": 1, "value": "testuser", "data_type": "string"}],
            username="testuser",
            session=db_session,
            request_type="change_bandwidth",
        )

    assert result is True

    stmt = select(CoAAudit).where(CoAAudit.request_id == task_id)
    audit = (await db_session.execute(stmt)).scalars().first()
    assert audit is not None
    assert audit.status == CoAStatus.SENT
    assert audit.request_type == "change_bandwidth"


@pytest.mark.integration
@pytest.mark.asyncio
@pytest.mark.xfail(reason="send_coa_request_async uses get_async_session() not db_session fixture", strict=False)
async def test_coa_publish_failure_marks_audit_failed(db_session):
    """Publish failure returns False and updates existing audit record to FAILED."""
    from app.domains.radius.services.radius_coa_service import radius_coa_service

    task_id = str(uuid.uuid4())

    with patch(
        "app.domains.radius.services.radius_coa_service.send_to_go_engine",
        new=AsyncMock(side_effect=RuntimeError("queue unavailable")),
    ):
        result = await radius_coa_service.send_coa_request_async(
            nas_ip="127.0.0.1",
            secret=SecretStr("testing123"),
            task_id=task_id,
            attributes=[{"id": 1, "value": "testuser", "data_type": "string"}],
            username="testuser",
            session=db_session,
            request_type="disconnect",
        )

    assert result is False

    stmt = select(CoAAudit).where(CoAAudit.request_id == task_id)
    audit = (await db_session.execute(stmt)).scalars().first()
    assert audit is not None
    assert audit.status == CoAStatus.FAILED
    assert audit.error_message is not None
    assert "queue unavailable" in audit.error_message


@pytest.mark.integration
@pytest.mark.asyncio
async def test_coa_audit_outcome_mapping_ack_nak_timeout(db_session):
    """ACK/NAK/TIMEOUT feedback should map to SUCCESS/FAILED/TIMEOUT."""
    from app.domains.radius.services.radius_coa_service import radius_coa_service

    task_id = str(uuid.uuid4())
    seed = CoAAudit(
        username="testuser",
        nas_ip="10.200.0.1",
        request_type="disconnect",
        attributes={"list": [{"id": 1, "value": "testuser", "data_type": "string"}]},
        status=CoAStatus.SENT,
        request_id=task_id,
    )
    db_session.add(seed)
    await db_session.flush()

    updated = await radius_coa_service.update_request_outcome(
        session=db_session,
        request_id=task_id,
        outcome="disconnect-ack",
        latency_ms=42.0,
    )
    assert updated is True

    stmt = select(CoAAudit).where(CoAAudit.request_id == task_id)
    audit = (await db_session.execute(stmt)).scalars().first()
    assert audit is not None
    assert audit.status == CoAStatus.SUCCESS
    assert audit.latency_ms == 42.0

    await radius_coa_service.update_request_outcome(
        session=db_session,
        request_id=task_id,
        outcome="coa-nak",
        error_message="rejected by NAS",
    )
    stmt = select(CoAAudit).where(CoAAudit.request_id == task_id)
    audit = (await db_session.execute(stmt)).scalars().first()
    assert audit is not None
    assert audit.status == CoAStatus.FAILED
    assert audit.error_message == "rejected by NAS"

    await radius_coa_service.update_request_outcome(
        session=db_session,
        request_id=task_id,
        outcome="timeout",
        error_message="no response",
    )
    stmt = select(CoAAudit).where(CoAAudit.request_id == task_id)
    audit = (await db_session.execute(stmt)).scalars().first()
    assert audit is not None
    assert audit.status == CoAStatus.TIMEOUT
    assert audit.error_message == "no response"


@pytest.mark.integration
@pytest.mark.asyncio
async def test_coa_invalid_nas_ip_handling():
    """Invalid NAS IP should fail validation early."""
    from app.domains.radius.services.radius_coa_service import radius_coa_service

    task_id = str(uuid.uuid4())

    with pytest.raises(ValueError):
        await radius_coa_service.send_coa_request_async(
            nas_ip="invalid_ip_address",
            secret=SecretStr("testing123"),
            task_id=task_id,
            attributes=[],
        )
