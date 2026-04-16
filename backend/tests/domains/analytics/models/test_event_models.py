"""
Tests for analytics/models/event_models.py — UserSessionEvent model.
Covers anonymize() logic (HMAC username, IP masking, MAC removal, detail cleanup).
"""

import pytest
from app.domains.analytics.models.event_models import LogSeverity, UserSessionEvent


class TestUserSessionEventFields:
    """Basic field and default value tests."""

    def test_create_minimal_event(self):
        event = UserSessionEvent(
            username="john",
            event_type="AUTH_LOGIN",
            message="Login success",
        )
        assert event.username == "john"
        assert event.event_type == "AUTH_LOGIN"
        assert event.severity == LogSeverity.INFO
        assert event.is_anonymized is False
        assert event.details == {}

    def test_severity_enum_values(self):
        assert LogSeverity.EMERGENCY == 0
        assert LogSeverity.DEBUG == 7
        assert LogSeverity.INFO == 6
        assert LogSeverity.WARNING == 4

    def test_repr(self):
        event = UserSessionEvent(
            username="alice",
            event_type="AUTH_FAIL",
            message="Bad password",
            severity=LogSeverity.WARNING,
        )
        r = repr(event)
        assert "alice" in r
        assert "AUTH_FAIL" in r
        assert "WARNING" in r


class TestUserSessionEventAnonymize:
    """Tests for the anonymize() GDPR compliance method."""

    def test_anonymize_replaces_username_with_hmac(self):
        event = UserSessionEvent(
            username="john.doe",
            event_type="ACCT_START",
            message="session started",
        )
        event.anonymize("test_secret_key")
        # Username should no longer be the original
        assert event.username != "john.doe"
        # Should be 16 char hex
        assert len(event.username) == 16
        assert event.is_anonymized is True

    def test_anonymize_masks_ipv4_to_slash24(self):
        event = UserSessionEvent(
            username="user",
            event_type="AUTH",
            message="auth",
            nas_ip="192.168.1.55",
        )
        event.anonymize("secret")
        # Last octet must be zeroed
        assert event.nas_ip == "192.168.1.0"

    def test_anonymize_masks_ipv6_to_slash48(self):
        event = UserSessionEvent(
            username="user",
            event_type="AUTH",
            message="auth",
            nas_ip="2001:db8:abcd:1234::1",
        )
        event.anonymize("secret")
        # Should be /48 network address
        assert event.nas_ip is not None
        assert "2001:db8:abcd" in event.nas_ip

    def test_anonymize_removes_mac(self):
        event = UserSessionEvent(
            username="user",
            event_type="AUTH",
            message="auth",
            client_mac="aa:bb:cc:dd:ee:ff",
        )
        event.anonymize("secret")
        assert event.client_mac is None

    def test_anonymize_cleans_sensitive_keys_from_details(self):
        event = UserSessionEvent(
            username="user",
            event_type="AUTH",
            message="auth",
            details={
                "password": "secret123",
                "token": "abc",
                "user_agent": "Mozilla/5.0",  # 'user_agent' has no sensitive word
                "location": "lobby",
            },
        )
        event.anonymize("secret")
        assert "password" not in event.details
        assert "token" not in event.details
        assert "location" not in event.details
        # Safe key should remain
        assert "user_agent" in event.details

    def test_anonymize_prefixes_message(self):
        event = UserSessionEvent(
            username="user",
            event_type="AUTH",
            message="This is the log message",
        )
        event.anonymize("secret")
        assert event.message.startswith("[ANONYMIZED]")

    def test_anonymize_is_idempotent(self):
        """Calling anonymize() twice should not re-process."""
        event = UserSessionEvent(
            username="user",
            event_type="AUTH",
            message="auth",
            nas_ip="10.0.0.1",
            client_mac="aa:bb:cc:dd:ee:ff",
        )
        event.anonymize("secret")
        username_after_first = event.username
        event.anonymize("secret")
        # Second call should be a no-op
        assert event.username == username_after_first

    def test_anonymize_invalid_ip_is_cleared(self):
        """An invalid IP address should be set to None instead of crashing."""
        event = UserSessionEvent(
            username="user",
            event_type="AUTH",
            message="auth",
            nas_ip="not_a_valid_ip",
        )
        event.anonymize("secret")
        assert event.nas_ip is None

    def test_anonymize_no_secret_key_uses_env_fallback(self):
        """Anonymize should work even without a provided key."""
        event = UserSessionEvent(
            username="john",
            event_type="AUTH",
            message="test",
        )
        # Should not raise, uses env fallback
        event.anonymize()
        assert event.is_anonymized is True
        assert event.username != "john"
