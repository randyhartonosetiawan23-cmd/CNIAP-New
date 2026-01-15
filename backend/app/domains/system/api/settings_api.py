from typing import Annotated

from app.api import deps
from app.domains.system.schemas.setting_schema import (
    SettingsGroupUpdate,
    SystemSettingRead,
)
from app.domains.system.services.setting_service import settings_service
from fastapi import APIRouter, Depends, HTTPException
from sqlmodel.ext.asyncio.session import AsyncSession

router = APIRouter(tags=["System Configuration"])


@router.get("/settings/{group}", response_model=list[SystemSettingRead])
async def get_settings_by_group(
    group: str,
    session: Annotated[AsyncSession, Depends(deps.get_session)],
    current_user: deps.CurrentUserDep = None,  # Require auth
) -> list[SystemSettingRead]:
    """Get all settings for a specific group (smtp, zabbix, etc)"""
    settings = await settings_service.get_by_group(session, group)

    # Mask secrets
    result = []
    for s in settings:
        val = s.value
        if s.is_secret and val:
            val = "********"

        result.append(
            SystemSettingRead(
                key=s.key,
                value=val,
                group=s.group,
                type=s.type,
                description=s.description,
                is_secret=s.is_secret,
            )
        )
    return result


@router.put("/settings/{group}", response_model=list[SystemSettingRead])
async def update_settings_group(
    group: str,
    update: SettingsGroupUpdate,
    session: Annotated[AsyncSession, Depends(deps.get_session)],
    current_user: deps.CurrentUserDep = None,  # Require admin
) -> list[SystemSettingRead]:
    """Bulk update settings"""
    if not current_user.is_superuser:
        raise HTTPException(status_code=403, detail="Admin access required")

    updated = await settings_service.update_bulk(
        session, group, update, current_user.username
    )
    return [
        SystemSettingRead(
            key=s.key,
            value="********" if s.is_secret else s.value,
            group=s.group,
            type=s.type,
            description=s.description,
            is_secret=s.is_secret,
        )
        for s in updated
    ]
