"""Privacy Settings API Integration Tests.

Tests for the Privacy & Retention Settings endpoints.
"""

from typing import TYPE_CHECKING

import pytest
from app.core.config import settings

if TYPE_CHECKING:
    from httpx import AsyncClient


class TestPrivacySettingsAPI:
    """Integration tests for /api/v1/settings/privacy endpoints."""

    @pytest.mark.asyncio
    async def test_get_privacy_settings(self, auth_async_client: AsyncClient) -> None:
        """Test GET privacy settings returns current config."""
        response = await auth_async_client.get("/api/v1/settings/privacy")

        assert response.status_code == 200
        data = response.json()["data"]

        # Verify expected fields are present
        assert "retention_enabled" in data
        assert "retention_days" in data
        assert "anonymize_after_retention" in data
        assert "warning_threshold_days" in data

        # Verify types
        assert isinstance(data["retention_enabled"], bool)
        assert isinstance(data["retention_days"], int)
        assert isinstance(data["anonymize_after_retention"], bool)
        assert isinstance(data["warning_threshold_days"], int)

    @pytest.mark.asyncio
    async def test_get_retention_options(self, auth_async_client: AsyncClient) -> None:
        """Test GET retention options returns valid dropdown data."""
        response = await auth_async_client.get("/api/v1/settings/privacy/options")

        assert response.status_code == 200
        data = response.json()["data"]

        # Should return list of options
        assert isinstance(data, list)
        assert len(data) > 0

        # Each option should have value, label, warning
        for option in data:
            assert "value" in option
            assert "label" in option
            assert "warning" in option
            assert isinstance(option["value"], int)
            assert isinstance(option["label"], str)
            assert isinstance(option["warning"], bool)

        # Verify recommended option exists
        labels = [opt["label"] for opt in data]
        assert any("Recommended" in label for label in labels)

    @pytest.mark.asyncio
    async def test_retention_options_have_warning_for_long_periods(
        self,
        auth_async_client: AsyncClient,
    ) -> None:
        """Test that long retention periods have warning flags."""
        response = await auth_async_client.get("/api/v1/settings/privacy/options")
        data = response.json()["data"]

        # Find 2 years option and permanent
        for option in data:
            if option["value"] == 0:  # Permanent
                assert option["warning"] is True, "Permanent should have warning"
            if option["value"] == 730:  # 2 years
                assert option["warning"] is True, "2 years should have warning"
            if option["value"] == 90:  # 90 days
                assert option["warning"] is False, "90 days should not have warning"


class TestPrivacyConfigIntegration:
    """Tests for config.py PII settings integration."""

    def test_pii_settings_exist_in_config(self) -> None:
        """Verify PII settings are accessible from config."""
        # These should not raise errors
        assert hasattr(settings, "PII_RETENTION_ENABLED")
        assert hasattr(settings, "PII_RETENTION_DAYS")
        assert hasattr(settings, "PII_ANONYMIZE_AFTER_RETENTION")
        assert hasattr(settings, "PII_RETENTION_WARNING_THRESHOLD_DAYS")

    def test_pii_defaults_are_sensible(self) -> None:
        """Verify default PII settings are reasonable."""
        # Default retention should be between 30 and 365 days
        assert 30 <= settings.PII_RETENTION_DAYS <= 365

        # Warning threshold should be 365 days (1 year)
        assert settings.PII_RETENTION_WARNING_THRESHOLD_DAYS == 365

    def test_pii_retention_enabled_by_default(self) -> None:
        """Verify retention is enabled by default."""
        assert settings.PII_RETENTION_ENABLED is True

    def test_pii_anonymize_default(self) -> None:
        """Verify anonymize (not delete) is default action."""
        assert settings.PII_ANONYMIZE_AFTER_RETENTION is True
