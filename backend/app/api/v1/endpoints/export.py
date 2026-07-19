"""Export API Endpoints - CSV/Excel Data Export.

[OWASP A01] All exports require authentication.
[OWASP A09] All export requests logged.
"""

# [DATE: 2026-07-19] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Resolve voucher export status filter type at runtime.
# REASON  : Pydantic 2.13 requires endpoint types while generating OpenAPI.
# IMPACT  : Export OpenAPI metadata; export HTTP contracts unchanged.
# REF     : none

from typing import Annotated, Literal

from fastapi import APIRouter, Query
from fastapi.responses import StreamingResponse
from structlog import get_logger

from app.api.deps import CurrentUserDep, SessionDep
from app.core.rate_limit import get_rate_limit_dependencies
from app.domains.analytics.services.export_service import export_service
from app.domains.hotspot.models.hotspot_models import VoucherStatus

logger = get_logger("api.export")

router = APIRouter(prefix="/export", tags=["Export"])


def _csv_response(data: str, filename: str) -> StreamingResponse:
    """Create CSV download response."""
    return StreamingResponse(
        iter([data]),
        media_type="text/csv",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "no-cache",
        },
    )


def _xlsx_response(data: bytes, filename: str) -> StreamingResponse:
    """Create XLSX download response."""
    return StreamingResponse(
        iter([data]),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "no-cache",
        },
    )


# ==============================================================================
# EXPORT ENDPOINTS
# ==============================================================================


@router.get("/users", dependencies=[*get_rate_limit_dependencies("write")])
async def export_users(
    session: SessionDep,
    current_user: CurrentUserDep,
    format: Annotated[
        Literal["csv", "xlsx"],
        Query(description="Export format"),
    ] = "csv",
    limit: Annotated[int, Query(ge=1, le=50000)] = 10000,
) -> StreamingResponse:
    """Export RADIUS users to CSV.

    [SECURITY] Passwords are masked.
    """
    logger.info(
        "export.users.request",
        user=current_user.username,
        format=format,
        limit=limit,
    )

    export_data = await export_service.export_radius_users(
        session,
        limit=limit,
        format=format,
    )

    if format == "xlsx":
        filename = f"radius_users_{_timestamp()}.xlsx"
        return _xlsx_response(export_data, filename)  # type: ignore[arg-type]

    filename = f"radius_users_{_timestamp()}.csv"
    return _csv_response(export_data, filename)  # type: ignore[arg-type]


@router.get("/sessions", dependencies=[*get_rate_limit_dependencies("write")])
async def export_sessions(
    session: SessionDep,
    current_user: CurrentUserDep,
    format: Annotated[Literal["csv", "xlsx"], Query()] = "csv",
    active_only: Annotated[
        bool,
        Query(description="Export only active sessions"),
    ] = False,
    limit: Annotated[int, Query(ge=1, le=50000)] = 10000,
) -> StreamingResponse:
    """Export RADIUS accounting sessions to CSV.
    """
    logger.info(
        "export.sessions.request",
        user=current_user.username,
        active_only=active_only,
        limit=limit,
    )

    csv_data = await export_service.export_sessions(
        session,
        active_only=active_only,
        limit=limit,
        format=format,
    )

    suffix = "active" if active_only else "all"

    if format == "xlsx":
        filename = f"sessions_{suffix}_{_timestamp()}.xlsx"
        return _xlsx_response(csv_data, filename)  # type: ignore[arg-type]

    filename = f"sessions_{suffix}_{_timestamp()}.csv"
    return _csv_response(csv_data, filename)  # type: ignore[arg-type]


@router.get("/vouchers", dependencies=[*get_rate_limit_dependencies("write")])
async def export_vouchers(
    session: SessionDep,
    current_user: CurrentUserDep,
    format: Annotated[Literal["csv", "xlsx"], Query()] = "csv",
    batch_id: Annotated[int | None, Query(description="Filter by batch ID")] = None,
    status: Annotated[
        VoucherStatus | None,
        Query(description="Filter by status"),
    ] = None,
    limit: Annotated[int, Query(ge=1, le=50000)] = 10000,
) -> StreamingResponse:
    """Export vouchers to CSV.

    Can filter by batch or status.
    """
    logger.info(
        "export.vouchers.request",
        user=current_user.username,
        batch_id=batch_id,
        status=status.value if status else None,
        limit=limit,
    )

    csv_data = await export_service.export_vouchers(
        session,
        batch_id=batch_id,
        status=status,
        limit=limit,
        format=format,
    )

    if format == "xlsx":
        filename = f"vouchers_{_timestamp()}.xlsx"
        return _xlsx_response(csv_data, filename)  # type: ignore[arg-type]

    filename = f"vouchers_{_timestamp()}.csv"
    return _csv_response(csv_data, filename)  # type: ignore[arg-type]


@router.get("/devices", dependencies=[*get_rate_limit_dependencies("write")])
async def export_devices(
    session: SessionDep,
    current_user: CurrentUserDep,
    format: Annotated[Literal["csv", "xlsx"], Query()] = "csv",
    limit: Annotated[int, Query(ge=1, le=10000)] = 1000,
) -> StreamingResponse:
    """Export NAS devices to CSV.

    [SECURITY] Secrets/communities are masked.
    """
    logger.info(
        "export.devices.request",
        user=current_user.username,
        limit=limit,
    )

    csv_data = await export_service.export_nas_devices(
        session,
        limit=limit,
        format=format,
    )

    if format == "xlsx":
        filename = f"nas_devices_{_timestamp()}.xlsx"
        return _xlsx_response(csv_data, filename)  # type: ignore[arg-type]

    filename = f"nas_devices_{_timestamp()}.csv"
    return _csv_response(csv_data, filename)  # type: ignore[arg-type]


# ==============================================================================
# HELPERS
# ==============================================================================


def _timestamp() -> str:
    """Generate timestamp for filename."""
    from datetime import UTC, datetime

    return datetime.now(UTC).strftime("%Y%m%d_%H%M%S")
