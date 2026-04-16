from datetime import UTC, datetime

from app.domains.observability.schemas.audit_schema import (
    AuditLogListResponse,
    AuditLogRead,
    IPAccessAction,
    IPAccessRuleCreate,
    IPAccessRuleRead,
    IPAccessRuleUpdate,
    LoginEventListResponse,
    LoginEventRead,
)


def test_audit_log_read_sanitization():
    log = AuditLogRead(
        id=1,
        timestamp=datetime.now(UTC),
        action="TEST_ACTION",
        message="A test message",
        details={
            "public_data": "val1",
            "password": "my_secret_password",
            "user_token": "some_jwt_token",
            "safe_detail": "hello",
        },
    )

    # Assert sanitization worked
    assert log.details["password"] == "********"
    assert log.details["user_token"] == "********"
    assert log.details["public_data"] == "val1"
    assert log.details["safe_detail"] == "hello"


def test_audit_log_read_empty_details():
    log = AuditLogRead(
        id=1,
        timestamp=datetime.now(UTC),
        action="TEST",
        message="Test empty",
        details={},
    )
    assert log.details == {}


def test_audit_log_list_response():
    resp = AuditLogListResponse(total=5)
    assert resp.total == 5
    assert resp.page == 1


def test_login_event_read():
    event = LoginEventRead(
        id=1,
        timestamp=datetime.now(UTC),
        username="testuser",
        event_type="login_success",
        success=True,
        risk_score=50,
    )
    assert event.username == "testuser"
    assert event.success is True
    assert event.risk_score == 50


def test_login_event_list_response():
    resp = LoginEventListResponse(total=10)
    assert resp.total == 10


def test_ip_access_rule_create():
    rule = IPAccessRuleCreate(
        ip_address="192.168.1.1/32",
        action=IPAccessAction.ALLOW,
        description="Office network",
    )
    assert rule.ip_address == "192.168.1.1/32"
    assert rule.action == IPAccessAction.ALLOW


def test_ip_access_rule_update():
    update = IPAccessRuleUpdate(action=IPAccessAction.DENY)
    assert update.action == IPAccessAction.DENY
    assert update.ip_address is None


def test_ip_access_rule_read():
    read = IPAccessRuleRead(
        id=5,
        ip_address="10.0.0.0/8",
        created_at=datetime.now(UTC),
        hit_count=10,
    )
    assert read.hit_count == 10
