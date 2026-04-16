"""
Widget API - CNIAP Enterprise v2.3.0
[DOMAIN] Network Analytics
[LAYER] API Router
[STATUS] Standardized (2026-01-25)

Purpose: Serve widget definitions and layouts to the frontend.
"""

from typing import TYPE_CHECKING

from app.core.responses import StandardJSONResponse
from app.domains.analytics.services.widget_registry import (
    widget_registry,
)
from fastapi import APIRouter, HTTPException

from app.api import deps

if TYPE_CHECKING:
    pass

router = APIRouter(tags=["Widgets"])


@router.get("/registry")
async def get_widget_registry() -> StandardJSONResponse:
    """
    Get all available widgets in the system.
    Frontend uses this to populate the 'Add Widget' drawer.
    """
    return StandardJSONResponse(content=widget_registry.list_widgets())


@router.get("/defaults")
async def get_default_layout() -> StandardJSONResponse:
    """
    Get the default dashboard layout for a new user.
    """
    return StandardJSONResponse(content=widget_registry.get_defaults_for_dashboard())


@router.post("/{widget_id}/data")
async def get_widget_data(
    widget_id: str,
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
) -> StandardJSONResponse:
    """
    Resolve data for a specific widget.
    Delegates to WidgetDataResolver.
    """
    from app.domains.analytics.services.widget_data_resolver import widget_resolver

    # 1. Get Widget Definition
    widget_def = widget_registry.get_widget(widget_id)
    if not widget_def:
        raise HTTPException(status_code=404, detail="Widget not found")

    # 2. Resolve Data
    # Pass session for DB queries, and transform rules
    data = await widget_resolver.resolve(
        widget_def.data_source,
        session=session,
        transform_rules=widget_def.transform_rules,
    )

    return StandardJSONResponse(content=data)


@router.post("/{widget_id}/actions/{action_id}")
async def execute_widget_action(
    widget_id: str,
    action_id: str,
    params: dict,
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
) -> StandardJSONResponse:
    """
    Execute an action trigger by a widget.
    Example: Zabbix Host Enable/Disable, User Disconnect.
    """
    from app.domains.analytics.services.widget_data_resolver import action_service

    # Permission check: require OPERATOR or higher role for widget actions
    from app.domains.identity.models.user_model import AdminRole

    allowed_roles = {AdminRole.SUPER_ADMIN, AdminRole.NET_OPS}
    if not current_user.is_superuser and current_user.admin_role not in allowed_roles:
        raise HTTPException(
            status_code=403,
            detail="Insufficient permissions for widget actions",
        )

    # 2. Execute
    success = await action_service.execute(action_id, params)

    if not success:
        raise HTTPException(status_code=400, detail="Action execution failed")

    return StandardJSONResponse(content={"action": action_id})
