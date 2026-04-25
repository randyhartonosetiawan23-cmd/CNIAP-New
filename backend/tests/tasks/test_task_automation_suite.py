from unittest.mock import AsyncMock, MagicMock, patch

# Capture real task objects before mocking
import app.domains.analytics.tasks.report_tasks as _report_mod
import pytest

_REAL_DAILY = _report_mod.generate_daily_report_task


@pytest.mark.asyncio
class TestTaskNotifications:
    async def test_send_email_task_success(self):
        with patch(
            "app.tasks.notifications.email_service.send_email",
            new_callable=AsyncMock,
        ) as mock_send:
            mock_send.return_value = True
            from app.tasks.notifications import send_email_task

            result = await send_email_task(to="test@ex.com", subject="S", body="B")
            assert result["success"] is True

    async def test_send_telegram_task_success(self):
        with patch(
            "app.services.telegram_service.telegram_service.send_message",
            new_callable=AsyncMock,
        ) as mock_send:
            mock_send.return_value = True
            from app.tasks.notifications import send_telegram_task

            result = await send_telegram_task(text="msg")
            assert result["success"] is True


@pytest.mark.asyncio
class TestTaskReports:
    async def test_generate_daily_report_success(self):
        mock_session = AsyncMock()
        mock_ctx = MagicMock()
        mock_ctx.__aenter__ = AsyncMock(return_value=mock_session)
        mock_ctx.__aexit__ = AsyncMock(return_value=None)

        with (
            patch(
                "app.domains.analytics.tasks.report_tasks.AsyncSessionLocal",
                return_value=mock_ctx,
            ),
            patch("app.domains.analytics.tasks.report_tasks.report_service") as mock_rs,
        ):
            mock_rs.generate_report = AsyncMock(
                return_value=MagicMock(filename="d.pdf"),
            )
            await _REAL_DAILY()
            mock_rs.generate_report.assert_called_once()
