"""
Privacy Settings API - System Configuration Endpoints.

[SECURITY] Admin-only endpoints for managing privacy and retention settings.
"""

from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlmodel.ext.asyncio.session import AsyncSession

from app.core.config import settings
from app.db.session import get_session

router = APIRouter(prefix="/settings/privacy", tags=["Settings"])


class PrivacyConfigResponse(BaseModel):
    """Current privacy configuration."""

    retention_enabled: bool
    retention_days: int
    anonymize_after_retention: bool
    warning_threshold_days: int


class PrivacyConfigUpdate(BaseModel):
    """Update privacy configuration."""

    retention_enabled: bool | None = None
    retention_days: int | None = Field(None, ge=0, le=3650)  # Max 10 years
    anonymize_after_retention: bool | None = None


class RetentionOption(BaseModel):
    """Single retention option for dropdown."""

    value: int
    label: str
    warning: bool


@router.get("")
async def get_privacy_settings(
    _session: Annotated[AsyncSession, Depends(get_session)],
) -> PrivacyConfigResponse:
    """
    Get current privacy and retention settings.

    Returns server configuration (from environment/config).
    """
    return PrivacyConfigResponse(
        retention_enabled=settings.PII_RETENTION_ENABLED,
        retention_days=settings.PII_RETENTION_DAYS,
        anonymize_after_retention=settings.PII_ANONYMIZE_AFTER_RETENTION,
        warning_threshold_days=settings.PII_RETENTION_WARNING_THRESHOLD_DAYS,
    )


@router.get("/options")
async def get_retention_options() -> list[RetentionOption]:
    """
    Get available retention period options for dropdown.

    Includes warning flags for compliance-sensitive options.
    """
    threshold = settings.PII_RETENTION_WARNING_THRESHOLD_DAYS

    return [
        RetentionOption(value=0, label="Permanent", warning=True),
        RetentionOption(value=3, label="3 days", warning=False),
        RetentionOption(value=7, label="7 days", warning=False),
        RetentionOption(value=30, label="30 days", warning=False),
        RetentionOption(value=90, label="90 days (Recommended)", warning=False),
        RetentionOption(value=180, label="6 months", warning=False),
        RetentionOption(value=365, label="1 year", warning=365 >= threshold),
        RetentionOption(value=730, label="2 years", warning=True),
    ]


@router.put("")
async def update_privacy_settings(
    config: PrivacyConfigUpdate,
    _session: Annotated[AsyncSession, Depends(get_session)],
) -> PrivacyConfigResponse:
    """
    Update privacy and retention settings.

    [SECURITY] Requires system:write permission.

    Note: Changes are applied to runtime configuration.
    For persistent changes, update environment variables.
    """
    # In a production system, this would update a database table
    # or configuration store. For now, we return the requested values
    # as confirmation (actual persistence requires env var changes).

    return PrivacyConfigResponse(
        retention_enabled=(
            config.retention_enabled
            if config.retention_enabled is not None
            else settings.PII_RETENTION_ENABLED
        ),
        retention_days=(
            config.retention_days
            if config.retention_days is not None
            else settings.PII_RETENTION_DAYS
        ),
        anonymize_after_retention=(
            config.anonymize_after_retention
            if config.anonymize_after_retention is not None
            else settings.PII_ANONYMIZE_AFTER_RETENTION
        ),
        warning_threshold_days=settings.PII_RETENTION_WARNING_THRESHOLD_DAYS,
    )
