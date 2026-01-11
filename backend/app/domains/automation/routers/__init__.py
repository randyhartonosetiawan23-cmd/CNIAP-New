"""
Automation Routers Module.

Exports all automation-related API routers.
"""

from app.domains.automation.routers.awx_callback_router import (
    router as awx_callback_router,
)
from app.domains.automation.routers.awx_router import router as awx_router
from app.domains.automation.routers.compliance_router import router as compliance_router
from app.domains.automation.routers.rollback_router import router as rollback_router
from app.domains.automation.routers.ztp_router import router as ztp_router

__all__ = [
    "awx_callback_router",
    "awx_router",
    "compliance_router",
    "rollback_router",
    "ztp_router",
]
