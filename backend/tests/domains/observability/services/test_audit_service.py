from datetime import UTC, datetime, timedelta
from typing import TYPE_CHECKING

import pytest
from app.domains.observability.services.audit_service import (
    AuditLog,
    audit_service,
)

if TYPE_CHECKING:
    from sqlmodel import Session


@pytest.mark.asyncio
async def test_log_action(db_session: Session):
    # Act
    await audit_service.log_action(
        db_session,
        action="test.action",
        username="testuser",
        details={"foo": "bar"},
        success=True,
    )
    # ...


@pytest.mark.asyncio
async def test_log_action_sanitization(db_session: Session):
    # Act
    await audit_service.log_action(
        db_session,
        action="test.sanitize",
        details={"password": "secret", "nested": {"token": "hidden"}},
    )
    # ...


@pytest.mark.asyncio
async def test_get_recent_logs(db_session: Session):
    # Arrange
    await audit_service.log_action(db_session, action="find.me", username="target")
    await audit_service.log_action(db_session, action="ignore.me", username="other")

    # Act
    await audit_service.get_recent_logs(db_session, action="find.me")
    # ...


@pytest.mark.asyncio
async def test_check_ip_access_default_allow(db_session: Session):
    # Arrange: No rules
    _allowed, _reason = await audit_service.check_ip_access(db_session, "1.2.3.4")
    # ...


@pytest.mark.asyncio
async def test_check_ip_access_blacklist(db_session: Session):
    # Arrange
    await audit_service.add_ip_rule(
        db_session,
        ip_address="10.0.0.1",
        rule_type="blacklist",
        description="Bad IP",
    )

    # Act & Assert
    _, _reason = await audit_service.check_ip_access(db_session, "10.0.0.1")
    # ...

    # Other IP allowed
    _, _ = await audit_service.check_ip_access(db_session, "10.0.0.2")
    # ...


@pytest.mark.asyncio
async def test_check_ip_access_whitelist(db_session: Session):
    # Arrange
    await audit_service.add_ip_rule(
        db_session,
        ip_address="192.168.0.0/24",
        rule_type="whitelist",
    )

    # Act & Assert
    # In range
    _, _ = await audit_service.check_ip_access(db_session, "192.168.0.100")
    # ...

    # Out of range
    _allowed, _reason = await audit_service.check_ip_access(db_session, "10.10.10.10")
    # ...


@pytest.mark.asyncio
async def test_cleanup_old_logs(db_session: Session):
    # Arrange
    # Manually insert old log
    old_log = AuditLog(
        action="old.log",
        timestamp=datetime.now(UTC) - timedelta(days=400),
        details={},
        success=True,
    )
    db_session.add(old_log)
    await db_session.commit()

    # Act
    await audit_service.cleanup_old_logs(db_session, retention_days=365)
    # ...
