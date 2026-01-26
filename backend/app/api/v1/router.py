"""
API Router configuration - Campus NMS vNext.

Aggregates all domain routers into a single API router.
"""

from fastapi import APIRouter, Depends

from app.api.scope_deps import ScopeGuard
from app.api.v1.endpoints import (
    analytics,
    audit,
    auth_admin,
    coa_api,
    dashboard,
    device_access,
    dynamic_nas_api,
    export,
    features,
    flow,
    grafana,
    infrastructure,
    login,
    metrics,
    monitoring,
    notifications,
    organization_api,
    profile_api,
    public,
    # radius,  # Removed: Redundant (Use domains.radius)
    radius_qos,
    roles,  # Restored roles
    rust_proxy,  # New Rust Proxy for Secure Engine Access
    # saml_api,  # Broken import (auth domain removed)
    settings_privacy,
    usage_api,
    users,
    ws,
    zabbix,
)
from app.domains.academic.routers import academic_router as academic_router
from app.domains.ai import router as ai_router
from app.domains.analytics.api import (
    aggregation_api,
    anomaly_api,
    reports_api,
    widget_api,
)
from app.domains.automation.routers import (
    ansible_runner_router,
    awx_callback_router,
    awx_router,
    compliance_router,
    config_design_router,
    device_ops_router,
    rollback_router,
    ztp_router,
)
from app.domains.billing.routers import billing as billing_router
from app.domains.billing.routers import payment as payment_router
from app.domains.hotspot import router as hotspot_router
from app.domains.identity.identity_api import router as auth_domain_router
from app.domains.ipam import router as ipam_router
from app.domains.policy import router as policy_router
from app.domains.radius import router as radius_domain_router
from app.domains.security import router as security_router
from app.domains.system.api import settings_api
from app.domains.topology.router import router as topology_router
from app.domains.traffic import router as traffic_router

api_router = APIRouter()

# WebSocket endpoint (registered first for priority)
api_router.include_router(ws.router, tags=["WebSocket"])

api_router.include_router(public.router, prefix="/public", tags=["Public"])
api_router.include_router(login.router, tags=["Auth (Legacy)"])
api_router.include_router(auth_domain_router, prefix="/auth", tags=["Auth"])
api_router.include_router(auth_admin.router, prefix="/auth", tags=["Auth Admin"])
# api_router.include_router(saml_api.router, prefix="/auth/saml", tags=["SAML"])
api_router.include_router(users.router, prefix="/users", tags=["Users"])
api_router.include_router(roles.router, prefix="/roles", tags=["Roles"])
api_router.include_router(
    radius_domain_router.router, prefix="/radius", tags=["Radius"]
)
api_router.include_router(radius_qos.router, prefix="/radius", tags=["Radius QoS"])
api_router.include_router(
    topology_router,
    prefix="/topology",
    tags=["Topology"],
    dependencies=[Depends(ScopeGuard())],
)
api_router.include_router(academic_router.router, prefix="/academic", tags=["Academic"])

# New Academic Routers (Organization & Profile)
api_router.include_router(
    organization_api.router, prefix="/organization", tags=["Organization"]
)
api_router.include_router(profile_api.router, prefix="/profiles", tags=["Profiles"])
api_router.include_router(widget_api.router, prefix="/widgets", tags=["Widgets"])
api_router.include_router(
    reports_api.router, prefix="/analytics/reports", tags=["Reporting"]
)
api_router.include_router(
    aggregation_api.router,
    prefix="/analytics/aggregation",
    tags=["Analytics (Aggregation)"],
)

# Phase 3 Routers
api_router.include_router(usage_api.router, prefix="/usage", tags=["Usage History"])
api_router.include_router(
    dynamic_nas_api.router, prefix="/radius/dynamic", tags=["Dynamic NAS"]
)
api_router.include_router(coa_api.router, prefix="/radius/coa", tags=["Radius CoA"])

api_router.include_router(
    config_design_router.router, prefix="/automation", tags=["Configuration Design"]
)
api_router.include_router(
    device_ops_router.router, prefix="/automation", tags=["Device Operations"]
)
api_router.include_router(ztp_router, prefix="/automation/ztp", tags=["Automation ZTP"])
api_router.include_router(awx_router, prefix="/automation/awx", tags=["Automation AWX"])
api_router.include_router(
    awx_callback_router, prefix="/automation/awx/callback", tags=["AWX Callbacks"]
)
api_router.include_router(
    compliance_router, prefix="/automation/compliance", tags=["Automation Compliance"]
)
api_router.include_router(
    rollback_router, prefix="/automation/rollback", tags=["Automation Rollback"]
)
api_router.include_router(
    ansible_runner_router.router, prefix="/automation", tags=["Ansible Local"]
)
api_router.include_router(policy_router.router, prefix="/policy", tags=["Policy"])
api_router.include_router(
    analytics.router,
    prefix="/analytics",
    tags=["Analytics"],
    dependencies=[Depends(ScopeGuard())],
)
api_router.include_router(billing_router.router, prefix="/billing", tags=["Billing"])

# New routers
api_router.include_router(audit.router, prefix="/audit", tags=["Audit"])
api_router.include_router(hotspot_router.router, prefix="/hotspot", tags=["Hotspot"])
api_router.include_router(payment_router.router, prefix="/payment", tags=["Payment"])
api_router.include_router(ipam_router.router, prefix="/ipam", tags=["IPAM"])
api_router.include_router(dashboard.router, prefix="/dashboard", tags=["Dashboard"])
api_router.include_router(monitoring.router, prefix="/monitoring", tags=["Monitoring"])
api_router.include_router(flow.router, tags=["Flow Analytics"])
api_router.include_router(zabbix.router, tags=["Zabbix Monitoring"])
api_router.include_router(grafana.router, tags=["Grafana Dashboards"])
api_router.include_router(
    infrastructure.router, tags=["Infrastructure"]
)  # Single Pane of Glass
api_router.include_router(
    notifications.router, prefix="/notifications", tags=["Notifications"]
)
api_router.include_router(export.router, tags=["Export"])
api_router.include_router(
    device_access.router, prefix="/device-access", tags=["Device Access Control"]
)
api_router.include_router(features.router, prefix="/features", tags=["Feature Flags"])
api_router.include_router(metrics.router, prefix="/metrics", tags=["Device Metrics"])
# api_router.include_router(radius.router)
api_router.include_router(traffic_router.router)
api_router.include_router(ai_router.router)
api_router.include_router(settings_privacy.router)
api_router.include_router(
    settings_api.router, prefix="/system", tags=["System Configuration"]
)
api_router.include_router(
    anomaly_api.router, prefix="/analytics/anomaly", tags=["Analytics (Anomaly)"]
)
api_router.include_router(security_router.router)
api_router.include_router(
    rust_proxy.router,
    prefix="/rust-proxy",
    tags=["Rust Engine Proxy (High Performance)"],
)
