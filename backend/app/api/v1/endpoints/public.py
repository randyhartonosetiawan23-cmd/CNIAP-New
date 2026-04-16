from typing import TYPE_CHECKING, Any

from fastapi import APIRouter
from sqlalchemy import func, select

from app.core.config import settings
from app.domains.ai.reasoning_engine import reasoning_engine
from app.domains.observability.models.monitoring_model import DeviceStatus
from app.domains.policy.services.geoip_service import geoip_service

if TYPE_CHECKING:
    from app.api import deps

router = APIRouter()


@router.get("/telemetry")
async def get_public_telemetry(session: deps.SessionDep) -> dict[str, Any]:
    """
    Public telemetry for Login Page visualization.
    Only returns high-level safe metrics (no sensitive details).
    """
    # 1. Active Assets Count
    # Count rows in DeviceStatus table (devices monitored by Zabbix/SNMP)
    # If table is empty, return 0 (prefer real data over demo baselines)
    stmt = select(func.count()).select_from(DeviceStatus)
    active_assets = (await session.execute(stmt)).scalar() or 0

    # 2. Core Uplink
    # Static capacity from config (real-time usage is too sensitive for public endpoint)
    core_uplink = settings.CORE_UPLINK_CAPACITY

    # 3. Geo-Routing Status
    geo_routing = "Enabled" if geoip_service.is_enabled else "Disabled"

    # 4. Threat Defense Status
    threat_defense = "Active" if reasoning_engine.is_active() else "Inactive"

    return {
        "active_assets": active_assets,
        "core_uplink": core_uplink,
        "geo_routing": geo_routing,
        "threat_defense": threat_defense,
    }
