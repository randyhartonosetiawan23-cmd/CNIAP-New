import logging
from typing import TYPE_CHECKING, Any

from sqlmodel import select

from app.domains.system.models.system_setting import SystemSetting

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

    from app.domains.system.schemas.setting_schema import (
        SettingsGroupUpdate,
    )

logger = logging.getLogger(__name__)


class SettingsService:
    async def get_all(self, session: AsyncSession) -> list[SystemSetting]:
        result = await session.execute(select(SystemSetting))
        return result.scalars().all()

    async def get_by_group(
        self,
        session: AsyncSession,
        group: str,
    ) -> list[SystemSetting]:
        result = await session.execute(
            select(SystemSetting).where(SystemSetting.group == group),
        )
        return result.scalars().all()

    async def get_value(
        self,
        session: AsyncSession,
        key: str,
        default: Any = None,
    ) -> Any:
        setting = await session.get(SystemSetting, key)
        if not setting:
            return default
        return self._cast_value(setting.value, setting.type)

    async def update_bulk(
        self,
        session: AsyncSession,
        group: str,
        update: SettingsGroupUpdate,
        user: str,
    ) -> list[SystemSetting]:
        """Update multiple settings in a group"""
        updated_settings = []

        for key, value in update.settings.items():
            # Composite key check or assume key is unique globally
            setting = await session.get(SystemSetting, key)
            if setting:
                # Basic validation
                if setting.group != group:
                    logger.warning(
                        "Attempt to update setting %s in wrong group %s",
                        key,
                        group,
                    )
                    continue

                setting.value = str(value)
                setting.updated_by = user
                session.add(setting)
                updated_settings.append(setting)
            else:
                # Optional: Create if not exists (Auto-provisioning)
                pass

        await session.commit()
        return updated_settings

    def _cast_value(self, value: str, type_: str) -> Any:
        if type_ == "int":
            return int(value)
        if type_ == "bool":
            return value.lower() == "true"
        return value

    async def initialize_defaults(self, session: AsyncSession) -> None:
        """Seed default settings if empty"""
        defaults = [
            # SMTP
            SystemSetting(
                key="smtp_host",
                value="",
                group="smtp",
                type="string",
                description="SMTP Server Host",
            ),
            SystemSetting(
                key="smtp_port",
                value="587",
                group="smtp",
                type="int",
                description="SMTP Port",
            ),
            SystemSetting(
                key="smtp_user",
                value="",
                group="smtp",
                type="string",
                description="SMTP Username",
            ),
            SystemSetting(
                key="smtp_pass",
                value="",
                group="smtp",
                type="string",
                is_secret=True,
                description="SMTP Password",
            ),
            SystemSetting(
                key="smtp_secure",
                value="true",
                group="smtp",
                type="bool",
                description="Use TLS/SSL",
            ),
            # Zabbix
            SystemSetting(
                key="zabbix_url",
                value="",
                group="zabbix",
                type="string",
                description="Zabbix API URL",
            ),
            SystemSetting(
                key="zabbix_token",
                value="",
                group="zabbix",
                type="string",
                is_secret=True,
                description="Zabbix API Token",
            ),
        ]

        for default in defaults:
            existing = await session.get(SystemSetting, default.key)
            if not existing:
                session.add(default)

        await session.commit()


settings_service = SettingsService()
