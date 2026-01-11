"""
Notification Tasks Tests.

Comprehensive tests for email and telegram notification tasks.
"""

from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock, patch

import pytest


class TestSendEmailTask:
    """Tests for send_email_task."""

    @pytest.mark.asyncio
    @patch("app.tasks.notifications.email_service")
    async def test_send_email_success(self, mock_email_service: MagicMock) -> None:
        """Test successful email sending."""
        from app.tasks.notifications import send_email_task

        mock_email_service.send_email.return_value = True

        result = await send_email_task(
            to="admin@campus.edu",
            subject="Test Subject",
            body="Test Body",
        )

        assert result["success"] is True
        assert result["to"] == "admin@campus.edu"
        assert result["subject"] == "Test Subject"
        mock_email_service.send_email.assert_called_once()

    @pytest.mark.asyncio
    @patch("app.tasks.notifications.email_service")
    async def test_send_email_failure(self, mock_email_service: MagicMock) -> None:
        """Test email sending failure."""
        from app.tasks.notifications import send_email_task

        mock_email_service.send_email.return_value = False

        result = await send_email_task(
            to="admin@campus.edu",
            subject="Test Subject",
            body="Test Body",
        )

        assert result["success"] is False

    @pytest.mark.asyncio
    @patch("app.tasks.notifications.email_service")
    async def test_send_email_with_html(self, mock_email_service: MagicMock) -> None:
        """Test email sending with HTML content."""
        from app.tasks.notifications import send_email_task

        mock_email_service.send_email.return_value = True

        result = await send_email_task(
            to="admin@campus.edu",
            subject="Test Subject",
            body="Plain text",
            html="<h1>HTML Content</h1>",
        )

        assert result["success"] is True
        mock_email_service.send_email.assert_called_once_with(
            to="admin@campus.edu",
            subject="Test Subject",
            body="Plain text",
            html="<h1>HTML Content</h1>",
            cc=None,
            bcc=None,
        )

    @pytest.mark.asyncio
    @patch("app.tasks.notifications.email_service")
    async def test_send_email_to_multiple_recipients(
        self, mock_email_service: MagicMock
    ) -> None:
        """Test email sending to multiple recipients."""
        from app.tasks.notifications import send_email_task

        mock_email_service.send_email.return_value = True
        recipients = ["admin1@campus.edu", "admin2@campus.edu"]

        result = await send_email_task(
            to=recipients,
            subject="Test Subject",
            body="Test Body",
        )

        assert result["success"] is True
        assert result["to"] == recipients


class TestSendAlertEmailTask:
    """Tests for send_alert_email_task."""

    @pytest.mark.asyncio
    @patch("app.tasks.notifications.email_service")
    async def test_send_alert_email_success(
        self, mock_email_service: MagicMock
    ) -> None:
        """Test successful alert email sending."""
        from app.tasks.notifications import send_alert_email_task

        mock_email_service.send_alert_notification.return_value = True

        result = await send_alert_email_task(
            to="admin@campus.edu",
            alert_title="Interface eth0 down",
            severity="high",
            host="ap-building-a-01",
        )

        assert result["success"] is True
        assert result["alert"] == "Interface eth0 down"
        assert result["severity"] == "high"
        assert result["host"] == "ap-building-a-01"

    @pytest.mark.asyncio
    @patch("app.tasks.notifications.email_service")
    async def test_send_alert_email_with_details(
        self, mock_email_service: MagicMock
    ) -> None:
        """Test alert email with details."""
        from app.tasks.notifications import send_alert_email_task

        mock_email_service.send_alert_notification.return_value = True
        details = {"trigger_id": "12345", "event_time": "2026-01-07T10:00:00"}

        result = await send_alert_email_task(
            to=["admin1@campus.edu", "admin2@campus.edu"],
            alert_title="High CPU Usage",
            severity="critical",
            host="server-01",
            details=details,
        )

        assert result["success"] is True
        mock_email_service.send_alert_notification.assert_called_once_with(
            to=["admin1@campus.edu", "admin2@campus.edu"],
            alert_title="High CPU Usage",
            severity="critical",
            host="server-01",
            details=details,
        )


class TestSendBatchEmailsTask:
    """Tests for send_batch_emails_task."""

    @pytest.mark.asyncio
    @patch("app.tasks.notifications.email_service")
    async def test_send_batch_emails_all_success(
        self, mock_email_service: MagicMock
    ) -> None:
        """Test batch email sending with all success."""
        from app.tasks.notifications import send_batch_emails_task

        mock_email_service.send_email.return_value = True
        recipients = ["user1@campus.edu", "user2@campus.edu", "user3@campus.edu"]

        result = await send_batch_emails_task(
            recipients=recipients,
            subject="Newsletter",
            body="Weekly update",
        )

        assert result["total"] == 3
        assert result["success"] == 3
        assert result["failed"] == 0

    @pytest.mark.asyncio
    @patch("app.tasks.notifications.email_service")
    async def test_send_batch_emails_partial_failure(
        self, mock_email_service: MagicMock
    ) -> None:
        """Test batch email sending with some failures."""
        from app.tasks.notifications import send_batch_emails_task

        # First two succeed, third fails
        mock_email_service.send_email.side_effect = [True, True, False]
        recipients = ["user1@campus.edu", "user2@campus.edu", "user3@campus.edu"]

        result = await send_batch_emails_task(
            recipients=recipients,
            subject="Newsletter",
            body="Weekly update",
        )

        assert result["total"] == 3
        assert result["success"] == 2
        assert result["failed"] == 1

    @pytest.mark.asyncio
    @patch("app.tasks.notifications.email_service")
    async def test_send_batch_emails_empty_recipients(
        self, mock_email_service: MagicMock
    ) -> None:
        """Test batch email with empty recipients."""
        from app.tasks.notifications import send_batch_emails_task

        result = await send_batch_emails_task(
            recipients=[],
            subject="Newsletter",
            body="Weekly update",
        )

        assert result["total"] == 0
        assert result["success"] == 0
        assert result["failed"] == 0


class TestSendTelegramTask:
    """Tests for send_telegram_task."""

    @pytest.mark.asyncio
    async def test_send_telegram_success(self) -> None:
        """Test successful telegram message sending."""
        from app.tasks.notifications import send_telegram_task

        with patch("app.services.telegram_service.telegram_service") as mock_tg:
            mock_tg.send_message = AsyncMock(return_value=True)

            result = await send_telegram_task(
                text="<b>Test:</b> Hello World",
                chat_id="123456789",
            )

            assert result["success"] is True
            assert result["chat_id"] == "123456789"

    @pytest.mark.asyncio
    async def test_send_telegram_default_chat(self) -> None:
        """Test telegram message with default chat ID."""
        from app.tasks.notifications import send_telegram_task

        with patch("app.services.telegram_service.telegram_service") as mock_tg:
            mock_tg.send_message = AsyncMock(return_value=True)

            result = await send_telegram_task(
                text="Test message",
                chat_id=None,
            )

            assert result["success"] is True
            assert result["chat_id"] is None


class TestSendTelegramAlertTask:
    """Tests for send_telegram_alert_task."""

    @pytest.mark.asyncio
    async def test_send_telegram_alert_success(self) -> None:
        """Test successful telegram alert sending."""
        from app.tasks.notifications import send_telegram_alert_task

        with patch("app.services.telegram_service.telegram_service") as mock_tg:
            mock_tg.send_alert = AsyncMock(return_value=True)

            result = await send_telegram_alert_task(
                title="Interface down",
                severity="critical",
                host="ap-building-a",
                details={"trigger": "12345"},
            )

            assert result["success"] is True
            assert result["title"] == "Interface down"
            assert result["severity"] == "critical"


class TestSendQuotaWarningTask:
    """Tests for send_quota_warning_task."""

    @pytest.mark.asyncio
    async def test_send_quota_warning_telegram(self) -> None:
        """Test quota warning via telegram."""
        from app.tasks.notifications import send_quota_warning_task

        with patch("app.services.telegram_service.telegram_service") as mock_tg:
            mock_tg.send_quota_warning = AsyncMock(return_value=True)

            result = await send_quota_warning_task(
                username="john_doe",
                usage_mb=900.0,
                limit_mb=1000.0,
                percent=90.0,
                channels=["telegram"],
            )

            assert result["username"] == "john_doe"
            assert result["percent"] == 90.0
            assert result["results"]["telegram"] is True

    @pytest.mark.asyncio
    async def test_send_quota_warning_email_not_implemented(self) -> None:
        """Test quota warning email channel (not implemented)."""
        from app.tasks.notifications import send_quota_warning_task

        result = await send_quota_warning_task(
            username="john_doe",
            usage_mb=900.0,
            limit_mb=1000.0,
            percent=90.0,
            channels=["email"],
        )

        # Email not implemented, should return False
        assert result["results"]["email"] is False

    @pytest.mark.asyncio
    async def test_send_quota_warning_default_channels(self) -> None:
        """Test quota warning with default channels."""
        from app.tasks.notifications import send_quota_warning_task

        with patch("app.services.telegram_service.telegram_service") as mock_tg:
            mock_tg.send_quota_warning = AsyncMock(return_value=True)

            result = await send_quota_warning_task(
                username="john_doe",
                usage_mb=800.0,
                limit_mb=1000.0,
                percent=80.0,
                channels=None,  # Use default
            )

            # Default is telegram
            assert "telegram" in result["results"]
