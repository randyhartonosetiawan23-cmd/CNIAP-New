"""
Comprehensive tests for app/domains/hotspot/services/event_service.py
Covers import_guests_from_csv and generate_vouchers_for_guests.
"""

from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.domains.hotspot.services.event_service import EventService, event_service


@pytest.fixture
def service():
    return EventService()


@pytest.fixture
def mock_session():
    session = AsyncMock()
    return session


def make_event(event_id=1, name="Test Event"):
    event = MagicMock()
    event.id = event_id
    event.name = name
    return event


def make_guest(guest_id=1, event_id=1, email="test@example.com"):
    guest = MagicMock()
    guest.id = guest_id
    guest.event_id = event_id
    guest.email = email
    guest.voucher = None
    return guest


def make_voucher(voucher_id=1, batch_id=1):
    v = MagicMock()
    v.id = voucher_id
    v.batch_id = batch_id
    v.guest_id = None
    return v


# =============================================================================
# import_guests_from_csv
# =============================================================================
class TestImportGuestsFromCsv:
    @pytest.mark.asyncio
    async def test_raises_when_event_not_found(self, service, mock_session):
        mock_session.get = AsyncMock(return_value=None)

        with pytest.raises(ValueError, match="Event not found"):
            await service.import_guests_from_csv(
                mock_session,
                999,
                "name,email\nJohn,john@test.com",
            )

    @pytest.mark.asyncio
    async def test_imports_new_guests(self, service, mock_session):
        event = make_event()
        mock_session.get = AsyncMock(return_value=event)

        # No existing guest
        scalars_mock = MagicMock()
        scalars_mock.first.return_value = None
        result_mock = MagicMock()
        result_mock.scalars.return_value = scalars_mock
        mock_session.execute = AsyncMock(return_value=result_mock)
        mock_session.add = MagicMock()
        mock_session.commit = AsyncMock()

        csv_content = (
            "John Doe,john@example.com,+628001234567\nJane Doe,jane@example.com"
        )
        result = await service.import_guests_from_csv(mock_session, 1, csv_content)

        assert result["imported"] == 2
        assert result["skipped"] == 0
        assert mock_session.add.call_count == 2

    @pytest.mark.asyncio
    async def test_skips_duplicate_guests(self, service, mock_session):
        event = make_event()
        mock_session.get = AsyncMock(return_value=event)

        # Existing guest
        existing = make_guest(email="john@example.com")
        scalars_mock = MagicMock()
        scalars_mock.first.return_value = existing
        result_mock = MagicMock()
        result_mock.scalars.return_value = scalars_mock
        mock_session.execute = AsyncMock(return_value=result_mock)
        mock_session.add = MagicMock()
        mock_session.commit = AsyncMock()

        csv_content = "John Doe,john@example.com"
        result = await service.import_guests_from_csv(mock_session, 1, csv_content)

        assert result["imported"] == 0
        assert result["skipped"] == 1
        mock_session.add.assert_not_called()

    @pytest.mark.asyncio
    async def test_skips_rows_with_insufficient_columns(self, service, mock_session):
        event = make_event()
        mock_session.get = AsyncMock(return_value=event)

        scalars_mock = MagicMock()
        scalars_mock.first.return_value = None
        result_mock = MagicMock()
        result_mock.scalars.return_value = scalars_mock
        mock_session.execute = AsyncMock(return_value=result_mock)
        mock_session.add = MagicMock()
        mock_session.commit = AsyncMock()

        # Row with only 1 column (less than 2 required)
        csv_content = "OnlyName"
        result = await service.import_guests_from_csv(mock_session, 1, csv_content)

        assert result["imported"] == 0
        assert result["skipped"] == 0

    @pytest.mark.asyncio
    async def test_imports_guest_without_phone(self, service, mock_session):
        event = make_event()
        mock_session.get = AsyncMock(return_value=event)

        scalars_mock = MagicMock()
        scalars_mock.first.return_value = None
        result_mock = MagicMock()
        result_mock.scalars.return_value = scalars_mock
        mock_session.execute = AsyncMock(return_value=result_mock)
        mock_session.add = MagicMock()
        mock_session.commit = AsyncMock()

        # Only name + email, no phone
        csv_content = "John Doe,john@example.com"
        result = await service.import_guests_from_csv(mock_session, 1, csv_content)

        assert result["imported"] == 1
        assert result["skipped"] == 0


# =============================================================================
# generate_vouchers_for_guests
# =============================================================================
class TestGenerateVouchersForGuests:
    @pytest.mark.asyncio
    async def test_returns_zero_when_no_guests(self, service, mock_session):
        scalars_mock = MagicMock()
        scalars_mock.all.return_value = []
        result_mock = MagicMock()
        result_mock.scalars.return_value = scalars_mock
        mock_session.execute = AsyncMock(return_value=result_mock)

        result = await service.generate_vouchers_for_guests(mock_session, 1, 1)
        assert result == 0

    @pytest.mark.asyncio
    async def test_generates_and_assigns_vouchers(self, service, mock_session):
        guests = [make_guest(1, email="a@b.com"), make_guest(2, email="c@d.com")]
        vouchers = [make_voucher(1, batch_id=99), make_voucher(2, batch_id=99)]

        calls = [0]

        async def execute_side_effect(stmt, *args, **kwargs):
            scalars_mock = MagicMock()
            if calls[0] == 0:  # First call: load guests
                scalars_mock.all.return_value = guests
                calls[0] += 1
            else:  # Second call: load vouchers
                scalars_mock.all.return_value = vouchers
            result_mock = MagicMock()
            result_mock.scalars.return_value = scalars_mock
            return result_mock

        mock_session.execute = AsyncMock(side_effect=execute_side_effect)
        mock_session.add = MagicMock()
        mock_session.commit = AsyncMock()

        with patch(
            "app.domains.hotspot.services.event_service.voucher_service",
        ) as mock_vs:
            mock_vs.generate_vouchers = AsyncMock(return_value=99)

            result = await service.generate_vouchers_for_guests(mock_session, 1, 1)

        assert result == 2
        assert mock_session.add.call_count == 2
        # Vouchers should have been linked to guests
        for v, g in zip(vouchers, guests, strict=False):
            assert v.guest_id == g.id


# =============================================================================
# Singleton
# =============================================================================
class TestSingleton:
    def test_is_event_service(self):
        assert isinstance(event_service, EventService)
