# ruff: noqa: I001
"""Unified Model Registry - CNIAP Backend
--------------------------------------
Enforces loading of all SQLModel classes into the registry before
any database initialization or mapper compilation occurs.

This resolves: "sqlalchemy.exc.InvalidRequestError: ... failed to locate a name"
"""

# 1. IPAM Models
from app.domains.ipam.models import ipam_models  # noqa: F401

# 2. Topology Models (Loaded after IPAM)
# MUST be imported before Radius/Nas to resolve 'Site', 'Room', 'Rack' relationships
from app.domains.topology.models import topology  # noqa: F401
from app.domains.topology.models import credential_model  # noqa: F401
from app.domains.topology.models import device_access_model  # noqa: F401
from app.domains.topology.models import group_model  # noqa: F401
from app.domains.topology.models import location_model  # noqa: F401

# 3. Radius Models (Loaded after Topology & IPAM)
from app.domains.radius.models import radius_models  # noqa: F401
from app.domains.radius.models import radius_qos  # noqa: F401
from app.domains.radius.models import radius_dictionary  # noqa: F401

# 4. Identity Models (Core Access)
from app.domains.identity.models import user_model  # noqa: F401
from app.domains.identity.models import auth_event  # noqa: F401
from app.domains.identity.models import password_model  # noqa: F401
from app.domains.identity.models import role_model  # noqa: F401
from app.domains.identity.models import session_model  # noqa: F401

# 5. Hotspot Models
from app.domains.hotspot.models import hotspot_models  # noqa: F401

# 6. Analytics Models
from app.domains.analytics.models import event_models  # noqa: F401
from app.domains.analytics.models import aggregation_models  # noqa: F401
from app.domains.analytics.models import analytics_meta_model  # noqa: F401
from app.domains.analytics.models import dashboard_model  # noqa: F401

# 7. Billing
from app.domains.billing.models import billing  # noqa: F401
from app.domains.billing.models import payment  # noqa: F401

# 8. Policy
from app.domains.policy.models import policy  # noqa: F401
from app.domains.policy.models import policy_group  # noqa: F401
from app.domains.policy.models import time  # noqa: F401

# 9. Academic
from app.domains.academic.models import academic  # noqa: F401
from app.domains.academic.models import calendar_event  # noqa: F401
from app.domains.academic.models import graduate_model  # noqa: F401
from app.domains.academic.models import organization  # noqa: F401
from app.domains.academic.models import profile  # noqa: F401

# 10. AI
from app.domains.ai.models import ai_core_models  # noqa: F401

# 11. Automation
from app.domains.automation.models import automation_model  # noqa: F401
from app.domains.automation.models import escalation_model  # noqa: F401
from app.domains.automation.models import ztp_model  # noqa: F401

# 12. Config
from app.domains.config.models import config_models  # noqa: F401

# 13. Observability
from app.domains.observability.models import audit_model  # noqa: F401
from app.domains.observability.models import monitoring_model  # noqa: F401
from app.domains.observability.models import notification  # noqa: F401

# 14. Security
from app.domains.security.models import consent_model  # noqa: F401

# 15. System
from app.domains.system.models import feature_flag  # noqa: F401
from app.domains.system.models import system_setting  # noqa: F401
from app.domains.system.models import taskiq_models  # noqa: F401

# 16. Traffic
from app.domains.traffic.models import dns_logs  # noqa: F401
from app.domains.traffic.models import flow_logs  # noqa: F401
# 17. NAS Outage Audit
from app.domains.observability.models import nas_outage_model  # noqa: F401

