"""API Router configuration - CNIAP Enterprise v0.9.

Aggregates all domain routers into a single API router.
[ZERO TRUST] All resource-access routes enforced with ScopeGuard.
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
    infrastructure,
    login,
    metrics,
    monitoring,
    nas_interface_api,  # [PERF 2026-05-13] Port-level monitoring
    notifications,
    organization_api,
    profile_api,
    proxy,
    public,
    # radius,  # Removed: Redundant (Use domains.radius)
    radius_qos,
    roles,  # Restored roles
    rust_proxy,  # New Rust Proxy for Secure Engine Access
    saml_api,
    settings_privacy,
    usage_api,
    users,
    ws,
    zabbix,
)
from app.core.rate_limit import get_rate_limit_dependencies
from app.domains.academic.routers import academic_router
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
from app.domains.security.pki_router import upload_router as pki_upload_router
from app.domains.system.api import settings_api
from app.domains.topology.router import router as topology_router
from app.domains.traffic import router as traffic_router

api_router = APIRouter()

# [ZERO TRUST] Reusable ScopeGuard dependency for all resource routes
_scope_guard = [Depends(ScopeGuard())]

# =====================================================================
# AUTH / PUBLIC / WEBSOCKET (No ScopeGuard — authentication endpoints)
# =====================================================================
api_router.include_router(ws.router, tags=["WebSocket"])
api_router.include_router(
    public.router,
    prefix="/public",
    tags=["Public"],
    dependencies=get_rate_limit_dependencies("public"),
)
api_router.include_router(
    login.router,
    tags=["Auth (Legacy)"],
    dependencies=get_rate_limit_dependencies("auth"),
)
api_router.include_router(
    auth_domain_router,
    prefix="/auth",
    tags=["Auth"],
    dependencies=get_rate_limit_dependencies("auth"),
)
api_router.include_router(
    auth_admin.router,
    prefix="/auth",
    tags=["Auth Admin"],
    dependencies=get_rate_limit_dependencies("auth"),
)
api_router.include_router(
    saml_api.router,
    prefix="/auth/saml",
    tags=["SAML"],
    dependencies=get_rate_limit_dependencies("auth"),
)
# External callbacks (use internal token auth, not user scope)
api_router.include_router(
    awx_callback_router,
    prefix="/automation/awx/callback",
    tags=["AWX Callbacks"],
    dependencies=get_rate_limit_dependencies("webhook"),
)
# Zabbix proxy (uses own auth mechanism)
api_router.include_router(
    proxy.router,
    dependencies=get_rate_limit_dependencies("global"),
)
# Feature flags (application-level config, not scope-scoped)
api_router.include_router(features.router, prefix="/features", tags=["Feature Flags"])

# =====================================================================
# PKI UPLOAD ROUTES (Core Edge)
# =====================================================================
# [DATE: 2026-07-21] [Antigravity]
# CHANGE      : Added PKI upload router registration.
# REASON      : Core Edge upload does not use user JWT auth (uses token auth and IP allowlisting).
# IMPACT      : API exposes upload endpoints under /api/v1/certificates/
# REF         : none
api_router.include_router(
    pki_upload_router,
    dependencies=get_rate_limit_dependencies("strict"),
)

# =====================================================================
# RESOURCE ROUTES — [ZERO TRUST] ScopeGuard enforced on all below
# =====================================================================

# --- Identity & Access ---
api_router.include_router(
    users.router,
    prefix="/users",
    tags=["Users"],
    dependencies=_scope_guard + get_rate_limit_dependencies("write"),
)
api_router.include_router(
    roles.router,
    prefix="/roles",
    tags=["Roles"],
    dependencies=_scope_guard + get_rate_limit_dependencies("write"),
)

# --- RADIUS ---
api_router.include_router(
    radius_domain_router.router,
    prefix="/radius",
    tags=["Radius"],
    dependencies=_scope_guard + get_rate_limit_dependencies("read"),
)
# [2026-05-19] engineer@sistem.id
# CHANGE  : Included unprotected_router for RADIUS to bypass global JWT scope guard
# REASON  : Allows internal docker-bridge network clients (FreeRADIUS) to perform client lookups via RADIUS_SECRET
# IMPACT  : API routing, FreeRADIUS integration
# REF     : none
api_router.include_router(
    radius_domain_router.unprotected_router,
    prefix="/radius",
    tags=["Radius Client Lookup"],
)

# [PERF 2026-05-13] Port-level monitoring endpoints
api_router.include_router(
    nas_interface_api.router,
    prefix="/radius/nas",
    tags=["NAS Interface Monitoring (Write)"],
    dependencies=_scope_guard + get_rate_limit_dependencies("write"),
)
api_router.include_router(
    nas_interface_api.read_router,
    prefix="/radius/nas",
    tags=["NAS Interface Monitoring (Read)"],
    dependencies=_scope_guard + get_rate_limit_dependencies("read"),
)
api_router.include_router(
    radius_qos.router,
    prefix="/radius",
    tags=["Radius QoS"],
    dependencies=_scope_guard + get_rate_limit_dependencies("write"),
)
api_router.include_router(
    dynamic_nas_api.router,
    prefix="/radius/dynamic",
    tags=["Dynamic NAS"],
    dependencies=_scope_guard + get_rate_limit_dependencies("write"),
)
api_router.include_router(
    coa_api.router,
    prefix="/radius/coa",
    tags=["Radius CoA"],
    dependencies=_scope_guard + get_rate_limit_dependencies("strict"),
)

# --- Topology ---
api_router.include_router(
    topology_router,
    prefix="/topology",
    tags=["Topology"],
    dependencies=_scope_guard,
)

# --- Academic ---
api_router.include_router(
    academic_router.router,
    prefix="/academic",
    tags=["Academic"],
    dependencies=_scope_guard,
)
api_router.include_router(
    organization_api.router,
    prefix="/organization",
    tags=["Organization"],
    dependencies=_scope_guard,
)
api_router.include_router(
    profile_api.router,
    prefix="/profiles",
    tags=["Profiles"],
    dependencies=_scope_guard,
)

# --- Analytics ---
api_router.include_router(
    widget_api.router,
    prefix="/widgets",
    tags=["Widgets"],
    dependencies=_scope_guard,
)
api_router.include_router(
    reports_api.router,
    prefix="/analytics/reports",
    tags=["Reporting"],
    dependencies=_scope_guard,
)
api_router.include_router(
    aggregation_api.router,
    prefix="/analytics/aggregation",
    tags=["Analytics (Aggregation)"],
    dependencies=_scope_guard,
)
api_router.include_router(
    analytics.router,
    prefix="/analytics",
    tags=["Analytics"],
    dependencies=_scope_guard,
)
api_router.include_router(
    anomaly_api.router,
    prefix="/analytics/anomaly",
    tags=["Analytics (Anomaly)"],
    dependencies=_scope_guard,
)
api_router.include_router(
    flow.router,
    tags=["Flow Analytics"],
    dependencies=_scope_guard,
)

# --- Usage ---
api_router.include_router(
    usage_api.router,
    prefix="/usage",
    tags=["Usage History"],
    dependencies=_scope_guard,
)

# --- Automation ---
api_router.include_router(
    config_design_router.router,
    prefix="/automation",
    tags=["Configuration Design"],
    dependencies=_scope_guard + get_rate_limit_dependencies("write"),
)
api_router.include_router(
    device_ops_router.router,
    prefix="/automation",
    tags=["Device Operations"],
    dependencies=_scope_guard + get_rate_limit_dependencies("write"),
)
api_router.include_router(
    ztp_router,
    prefix="/automation/ztp",
    tags=["Automation ZTP"],
    dependencies=_scope_guard + get_rate_limit_dependencies("write"),
)
api_router.include_router(
    awx_router,
    prefix="/automation/awx",
    tags=["Automation AWX"],
    dependencies=_scope_guard + get_rate_limit_dependencies("write"),
)
api_router.include_router(
    compliance_router,
    prefix="/automation/compliance",
    tags=["Automation Compliance"],
    dependencies=_scope_guard + get_rate_limit_dependencies("write"),
)
api_router.include_router(
    rollback_router,
    prefix="/automation/rollback",
    tags=["Automation Rollback"],
    dependencies=_scope_guard + get_rate_limit_dependencies("strict"),
)
api_router.include_router(
    ansible_runner_router.router,
    prefix="/automation",
    tags=["Ansible Local"],
    dependencies=_scope_guard + get_rate_limit_dependencies("strict"),
)

# --- Policy ---
api_router.include_router(
    policy_router.router,
    prefix="/policy",
    tags=["Policy"],
    dependencies=_scope_guard + get_rate_limit_dependencies("write"),
)

# --- Billing & Payment ---
api_router.include_router(
    billing_router.router,
    prefix="/billing",
    tags=["Billing"],
    dependencies=_scope_guard + get_rate_limit_dependencies("write"),
)
api_router.include_router(
    payment_router.router,
    prefix="/payment",
    tags=["Payment"],
    dependencies=_scope_guard + get_rate_limit_dependencies("strict"),
)

# --- Operations & Monitoring ---
api_router.include_router(
    audit.router,
    prefix="/audit",
    tags=["Audit"],
    dependencies=_scope_guard,
)
api_router.include_router(
    hotspot_router.router,
    prefix="/hotspot",
    tags=["Hotspot"],
    dependencies=_scope_guard,
)
api_router.include_router(
    ipam_router.router,
    prefix="/ipam",
    tags=["IPAM"],
    dependencies=_scope_guard,
)
api_router.include_router(
    dashboard.router,
    prefix="/dashboard",
    tags=["Dashboard"],
    dependencies=_scope_guard,
)
api_router.include_router(
    metrics.router,
    prefix="/metrics",
    tags=["Metrics"],
    dependencies=_scope_guard,
)
api_router.include_router(
    monitoring.router,
    prefix="/monitoring",
    tags=["Monitoring"],
    dependencies=_scope_guard,
)
api_router.include_router(
    zabbix.router,
    tags=["Zabbix Monitoring"],
    dependencies=_scope_guard,
)
api_router.include_router(
    infrastructure.router,
    tags=["Infrastructure"],  # Single Pane of Glass
    dependencies=_scope_guard,
)
api_router.include_router(
    notifications.router,
    prefix="/notifications",
    tags=["Notifications"],
    dependencies=_scope_guard,
)
api_router.include_router(
    export.router,
    tags=["Export"],
    dependencies=_scope_guard,
)
api_router.include_router(
    device_access.router,
    prefix="/device-access",
    tags=["Device Access Control"],
    dependencies=_scope_guard,
)

# --- Traffic & AI ---
api_router.include_router(traffic_router.router, dependencies=_scope_guard)
api_router.include_router(ai_router.router, dependencies=_scope_guard)

# --- Settings & Security ---
api_router.include_router(
    settings_privacy.router,
    dependencies=_scope_guard + get_rate_limit_dependencies("write"),
)
api_router.include_router(
    settings_api.router,
    prefix="/system",
    tags=["System Configuration"],
    dependencies=_scope_guard + get_rate_limit_dependencies("strict"),
)
api_router.include_router(
    security_router.router,
    dependencies=_scope_guard + get_rate_limit_dependencies("strict"),
)
api_router.include_router(
    rust_proxy.router,
    prefix="/rust-proxy",
    tags=["Rust Engine Proxy (High Performance)"],
    dependencies=_scope_guard,
)
