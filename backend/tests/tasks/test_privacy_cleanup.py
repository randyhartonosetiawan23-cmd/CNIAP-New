"""
Privacy Cleanup Task Unit Tests.

Tests for the scheduled PII cleanup functionality.
"""

from datetime import UTC, datetime, timedelta

import pytest
from app.domains.analytics.models.analytics_model import UserSessionEvent


class TestPrivacyCleanupTask:
    """Unit tests for privacy_cleanup_task module."""

    @pytest.fixture
    def sample_session_event(self) -> UserSessionEvent:
        """Create a sample UserSessionEvent for testing."""
        return UserSessionEvent(
            id=1,
            timestamp=datetime.now(UTC) - timedelta(days=100),  # 100 days old
            username="test_user",
            source_component="test",
            event_type="AUTH_LOGIN",
            message="Test login event",
            nas_ip="192.168.1.100",
            client_mac="AA:BB:CC:DD:EE:FF",
            is_anonymized=False,
        )

    def test_user_session_event_anonymize(
        self, sample_session_event: UserSessionEvent
    ) -> None:
        """Test that anonymize() method works correctly."""
        event = sample_session_event
        original_username = event.username
        original_ip = event.nas_ip
        # original_mac = event.client_mac

        # Call anonymize
        event.anonymize(secret_key="test_secret_key")

        # Verify anonymization happened
        assert event.is_anonymized is True
        assert event.username != original_username  # Should be hashed
        assert event.nas_ip != original_ip  # Should be masked
        assert event.client_mac is None  # Should be removed
        assert "[ANONYMIZED]" in event.message

    def test_anonymize_is_idempotent(
        self, sample_session_event: UserSessionEvent
    ) -> None:
        """Test that calling anonymize() twice doesn't change result."""
        event = sample_session_event

        # First anonymization
        event.anonymize(secret_key="test_secret_key")
        first_username = event.username
        first_message = event.message

        # Second anonymization (should be no-op)
        event.anonymize(secret_key="test_secret_key")

        # Should be identical
        assert event.username == first_username
        assert event.message == first_message

    def test_anonymize_handles_ipv4(self) -> None:
        """Test IPv4 address masking."""
        event = UserSessionEvent(
            timestamp=datetime.now(UTC),
            username="user",
            source_component="test",
            event_type="TEST",
            message="test",
            nas_ip="192.168.1.123",
            is_anonymized=False,
        )

        event.anonymize()

        # IPv4 should be masked to /24 (last octet zeroed)
        assert event.nas_ip == "192.168.1.0"

    def test_anonymize_handles_ipv6(self) -> None:
        """Test IPv6 address masking."""
        event = UserSessionEvent(
            timestamp=datetime.now(UTC),
            username="user",
            source_component="test",
            event_type="TEST",
            message="test",
            nas_ip="2001:db8:85a3::8a2e:370:7334",
            is_anonymized=False,
        )

        event.anonymize()

        # IPv6 should be masked to /48
        assert event.nas_ip is not None
        assert event.nas_ip.startswith("2001:db8:85a3::")

    def test_anonymize_cleans_sensitive_details(self) -> None:
        """Test that sensitive keys are removed from details JSON."""
        event = UserSessionEvent(
            timestamp=datetime.now(UTC),
            username="user",
            source_component="test",
            event_type="TEST",
            message="test",
            details={
                "normal_key": "value",
                "password": "secret123",
                "token": "abc123",
                "location": "secret place",
            },
            is_anonymized=False,
        )

        # original_details = event.details.copy()
        event.anonymize()

        # Sensitive keys should be removed (if implementation cleans them)
        # Note: The current implementation may clear all details or selectively
        # Check that password/token are NOT in final details
        assert "password" not in event.details
        assert "token" not in event.details


class TestCleanupTaskLogic:
    """Tests for the cleanup task execution logic."""

    def test_pii_retention_config_exists(self) -> None:
        """Test that PII retention settings are accessible."""
        from app.core.config import settings

        # These should not raise errors
        assert hasattr(settings, "PII_RETENTION_ENABLED")
        assert hasattr(settings, "PII_RETENTION_DAYS")
        assert hasattr(settings, "PII_ANONYMIZE_AFTER_RETENTION")
