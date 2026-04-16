"""
Comprehensive tests for app/domains/system/services/setting_service.py
Targets 100% coverage of all CRUD operations.
"""

from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock

import pytest
from app.domains.system.schemas.setting_schema import SettingsGroupUpdate
from app.domains.system.services.setting_service import (
    SettingsService,
    settings_service,
)


@pytest.fixture
def service():
    return SettingsService()


@pytest.fixture
def mock_session():
    session = AsyncMock()
    return session


def make_setting(key="smtp_host", value="localhost", group="smtp", type_="string"):
    setting = MagicMock()
    setting.key = key
    setting.value = value
    setting.group = group
    setting.type = type_
    return setting


# =============================================================================
# get_all
# =============================================================================
class TestGetAll:
    @pytest.mark.asyncio
    async def test_returns_all_settings(self, service, mock_session):
        s1 = make_setting("k1", "v1")
        s2 = make_setting("k2", "v2")
        scalars_mock = MagicMock()
        scalars_mock.all.return_value = [s1, s2]
        result_mock = MagicMock()
        result_mock.scalars.return_value = scalars_mock
        mock_session.execute = AsyncMock(return_value=result_mock)

        result = await service.get_all(mock_session)
        assert result == [s1, s2]

    @pytest.mark.asyncio
    async def test_returns_empty_list_when_no_settings(self, service, mock_session):
        scalars_mock = MagicMock()
        scalars_mock.all.return_value = []
        result_mock = MagicMock()
        result_mock.scalars.return_value = scalars_mock
        mock_session.execute = AsyncMock(return_value=result_mock)

        result = await service.get_all(mock_session)
        assert result == []


# =============================================================================
# get_by_group
# =============================================================================
class TestGetByGroup:
    @pytest.mark.asyncio
    async def test_returns_settings_for_group(self, service, mock_session):
        settings_list = [make_setting("smtp_host", "localhost", "smtp")]
        scalars_mock = MagicMock()
        scalars_mock.all.return_value = settings_list
        result_mock = MagicMock()
        result_mock.scalars.return_value = scalars_mock
        mock_session.execute = AsyncMock(return_value=result_mock)

        result = await service.get_by_group(mock_session, "smtp")
        assert result == settings_list

    @pytest.mark.asyncio
    async def test_returns_empty_list_for_unknown_group(self, service, mock_session):
        scalars_mock = MagicMock()
        scalars_mock.all.return_value = []
        result_mock = MagicMock()
        result_mock.scalars.return_value = scalars_mock
        mock_session.execute = AsyncMock(return_value=result_mock)

        result = await service.get_by_group(mock_session, "nonexistent")
        assert result == []


# =============================================================================
# get_value
# =============================================================================
class TestGetValue:
    @pytest.mark.asyncio
    async def test_returns_default_when_not_found(self, service, mock_session):
        mock_session.get = AsyncMock(return_value=None)
        result = await service.get_value(
            mock_session,
            "missing_key",
            default="default_val",
        )
        assert result == "default_val"

    @pytest.mark.asyncio
    async def test_returns_string_value(self, service, mock_session):
        setting = make_setting("smtp_host", "mail.example.com", type_="string")
        mock_session.get = AsyncMock(return_value=setting)
        result = await service.get_value(mock_session, "smtp_host")
        assert result == "mail.example.com"

    @pytest.mark.asyncio
    async def test_returns_int_value(self, service, mock_session):
        setting = make_setting("smtp_port", "587", type_="int")
        mock_session.get = AsyncMock(return_value=setting)
        result = await service.get_value(mock_session, "smtp_port")
        assert result == 587

    @pytest.mark.asyncio
    async def test_returns_bool_true(self, service, mock_session):
        setting = make_setting("smtp_secure", "true", type_="bool")
        mock_session.get = AsyncMock(return_value=setting)
        result = await service.get_value(mock_session, "smtp_secure")
        assert result is True

    @pytest.mark.asyncio
    async def test_returns_bool_false(self, service, mock_session):
        setting = make_setting("smtp_secure", "false", type_="bool")
        mock_session.get = AsyncMock(return_value=setting)
        result = await service.get_value(mock_session, "smtp_secure")
        assert result is False

    @pytest.mark.asyncio
    async def test_returns_none_default_when_not_found(self, service, mock_session):
        mock_session.get = AsyncMock(return_value=None)
        result = await service.get_value(mock_session, "key")
        assert result is None


# =============================================================================
# update_bulk
# =============================================================================
class TestUpdateBulk:
    @pytest.mark.asyncio
    async def test_updates_settings_in_correct_group(self, service, mock_session):
        setting = make_setting("smtp_host", "old_value", "smtp")
        mock_session.get = AsyncMock(return_value=setting)
        mock_session.add = MagicMock()
        mock_session.commit = AsyncMock()

        update = SettingsGroupUpdate(settings={"smtp_host": "new_value"})
        result = await service.update_bulk(mock_session, "smtp", update, "admin")

        assert len(result) == 1
        assert setting.value == "new_value"
        assert setting.updated_by == "admin"
        mock_session.commit.assert_awaited_once()

    @pytest.mark.asyncio
    async def test_skips_settings_from_wrong_group(self, service, mock_session):
        setting = make_setting("smtp_host", "old", "zabbix")  # wrong group
        mock_session.get = AsyncMock(return_value=setting)
        mock_session.add = MagicMock()
        mock_session.commit = AsyncMock()

        update = SettingsGroupUpdate(settings={"smtp_host": "new"})
        result = await service.update_bulk(mock_session, "smtp", update, "admin")

        assert len(result) == 0
        mock_session.add.assert_not_called()

    @pytest.mark.asyncio
    async def test_skips_nonexistent_settings(self, service, mock_session):
        mock_session.get = AsyncMock(return_value=None)
        mock_session.add = MagicMock()
        mock_session.commit = AsyncMock()

        update = SettingsGroupUpdate(settings={"nonexistent_key": "value"})
        result = await service.update_bulk(mock_session, "smtp", update, "admin")

        assert len(result) == 0
        mock_session.add.assert_not_called()

    @pytest.mark.asyncio
    async def test_updates_multiple_settings(self, service, mock_session):
        settings_map = {
            "smtp_host": make_setting("smtp_host", "old", "smtp"),
            "smtp_port": make_setting("smtp_port", "25", "smtp", "int"),
        }

        async def mock_get(model, key):
            return settings_map.get(key)

        mock_session.get = mock_get
        mock_session.add = MagicMock()
        mock_session.commit = AsyncMock()

        update = SettingsGroupUpdate(
            settings={"smtp_host": "mail.new.com", "smtp_port": "587"},
        )
        result = await service.update_bulk(mock_session, "smtp", update, "admin")

        assert len(result) == 2


# =============================================================================
# _cast_value
# =============================================================================
class TestCastValue:
    def test_cast_int(self, service):
        assert service._cast_value("42", "int") == 42

    def test_cast_bool_true(self, service):
        assert service._cast_value("true", "bool") is True

    def test_cast_bool_false(self, service):
        assert service._cast_value("false", "bool") is False

    def test_cast_bool_true_uppercase(self, service):
        assert service._cast_value("TRUE", "bool") is True

    def test_cast_string(self, service):
        assert service._cast_value("hello", "string") == "hello"

    def test_cast_unknown_type_returns_raw(self, service):
        assert service._cast_value("value", "unknown") == "value"


# =============================================================================
# initialize_defaults
# =============================================================================
class TestInitializeDefaults:
    @pytest.mark.asyncio
    async def test_seeds_when_empty(self, service, mock_session):
        mock_session.get = AsyncMock(return_value=None)  # Nothing exists
        mock_session.add = MagicMock()
        mock_session.commit = AsyncMock()

        await service.initialize_defaults(mock_session)

        # Should add 7 default settings (smtp_host, smtp_port, smtp_user, smtp_pass, smtp_secure, zabbix_url, zabbix_token)
        assert mock_session.add.call_count == 7
        mock_session.commit.assert_awaited_once()

    @pytest.mark.asyncio
    async def test_skips_when_already_exists(self, service, mock_session):
        existing = make_setting("smtp_host")
        mock_session.get = AsyncMock(return_value=existing)  # All exist
        mock_session.add = MagicMock()
        mock_session.commit = AsyncMock()

        await service.initialize_defaults(mock_session)

        mock_session.add.assert_not_called()


# =============================================================================
# Singleton instance
# =============================================================================
class TestSingleton:
    def test_singleton_is_settings_service(self):
        assert isinstance(settings_service, SettingsService)
