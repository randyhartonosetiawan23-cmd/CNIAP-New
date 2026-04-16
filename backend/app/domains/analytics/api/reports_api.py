"""
Reporting API - CNIAP Enterprise v2.3.0
[DOMAIN] Network Analytics
[LAYER] API Router
[STATUS] Standardized (2026-01-25)

Purpose: Generate and download system reports (PDF/CSV).
"""

from typing import TYPE_CHECKING

from app.core.responses import StandardJSONResponse
from app.domains.analytics.services.report_service import report_service
from fastapi import APIRouter, HTTPException, Response

from app.api import deps
from app.domains.analytics.schemas.report_schema import ReportRequest

if TYPE_CHECKING:
    pass

router = APIRouter(tags=["Reporting"])


@router.post("/generate")
async def generate_report(
    session: deps.SessionDep,
    current_user: deps.CurrentUserDep,
    request: ReportRequest,
) -> Response:
    """
    Generate a PDF/CSV report on demand.

    Args:
        request: Report parameters (type, date range, format)

    Returns:
        Binary file content with correct Content-Type (application/pdf or text/csv)
    """
    try:
        # Generate report content (bytes)
        content, filename, media_type = await report_service.generate_report(
            session,
            request,
        )

        return Response(
            content=content,
            media_type=media_type,
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )

    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    except Exception as e:
        # Log exception with full traceback
        from structlog import get_logger

        logger = get_logger("api.reports")
        logger.exception("report.generate.failed", error=str(e))
        raise HTTPException(
            status_code=500,
            detail=f"Report generation failed: {e!s}",
        ) from e


@router.get("/types")
async def get_report_types() -> StandardJSONResponse:
    """
    Get available report types for the UI selector.
    """
    return StandardJSONResponse(
        content=[
            {
                "id": "usage",
                "name": "User Usage Report",
                "description": "Bandwidth and session usage per user",
            },
            {
                "id": "sla",
                "name": "SLA & Uptime Report",
                "description": "System availability and performance metrics",
            },
            {
                "id": "security",
                "name": "Security Threat Report",
                "description": "Blocked attacks, anomalies, and failed logins",
            },
            {
                "id": "voucher",
                "name": "Voucher Usage Report",
                "description": "Voucher activation and consumption stats",
            },
            {
                "id": "capacity",
                "name": "Network Capacity Report",
                "description": "Peak usage and trend analysis",
            },
        ],
    )
