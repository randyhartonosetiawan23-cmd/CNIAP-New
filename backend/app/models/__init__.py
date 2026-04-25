# ============================================================================
# [CRITICAL] Import ALL models here for Alembic autogenerate detection
# These imports register the models with SQLModel.metadata
# ============================================================================
# DO NOT REMOVE ANY IMPORTS - All models MUST be imported for schema generation
# ============================================================================

# Academic Domain
from app.domains.academic.models import academic, graduate_model, organization, profile
from app.domains.academic.models.calendar_event import AcademicCalendarEvent

# Analytics Domain (26+ tables)
from app.domains.ai.models.ai_core_models import AnomalyEvent
from app.domains.analytics.models import (
    analytics_meta_model,
    dashboard_model,
    event_models,
)

# Automation & Config
from app.domains.automation.models import automation_model, escalation_model
from app.domains.automation.models.config_snapshot import (
    ConfigSnapshot,
    RollbackHistory,
)
from app.domains.automation.models.ztp_model import ZtpProfile

# Billing Domain
from app.domains.billing.models import billing, payment

# Config Domain
from app.domains.config.models import config_models

# Hotspot Domain
from app.domains.hotspot.models import hotspot_models as hotspot

# Identity Domain
from app.domains.identity.models import (
    password_model,
    role_model,
    session_model,
    user_model,
)

# IPAM Domain
from app.domains.ipam.models import ipam_models as ipam

# Observability Domain
from app.domains.observability.models import audit_model, monitoring_model

# Policy Domain
from app.domains.policy.models import policy as policy_model
from app.domains.policy.models import time as time_policy_model
from app.domains.policy.models.policy_group import PolicyGroup, PolicyGroupMembership

# Radius Domain
from app.domains.radius import models as radius_models

# Security Domain
from app.domains.security.models import consent_model

# System Domain
from app.domains.system.models.feature_flag import FeatureFlag
from app.domains.system.models.system_setting import SystemSetting
from app.domains.system.models.taskiq_models import TaskDeadLetter

# Topology Domain
from app.domains.topology.models import (
    credential_model,
    device_access_model,
    location_model,
    topology,
)
from app.domains.topology.models.group_model import DeviceGroup

# Traffic Domain
from app.domains.traffic.models.dns_logs import DNSQueryLog, DNSTopDomainsHourly
from app.domains.traffic.models.flow_logs import NetFlowLog

# [NOTE] ConfigSnapshot and RollbackHistory use SQLAlchemy Base (not SQLModel).
# They are registered via app.core.models.base.Base.metadata which is also
# included in alembic/env.py target_metadata for autogenerate detection.

# [LINTING] F401: Mark all imports as intentional re-exports for Alembic
__all__ = [
    "AcademicCalendarEvent",
    "AnomalyEvent",
    "ConfigSnapshot",
    "DNSQueryLog",
    "DNSTopDomainsHourly",
    "DeviceGroup",
    "FeatureFlag",
    "NetFlowLog",
    "PolicyGroup",
    "PolicyGroupMembership",
    "RollbackHistory",
    "SystemSetting",
    "TaskDeadLetter",
    "ZtpProfile",
    "academic",
    "analytics_meta_model",
    "audit_model",
    "automation_model",
    "billing",
    "config_models",
    "consent_model",
    "credential_model",
    "dashboard_model",
    "device_access_model",
    "escalation_model",
    "event_models",
    "graduate_model",
    "hotspot",
    "ipam",
    "location_model",
    "monitoring_model",
    "organization",
    "password_model",
    "payment",
    "policy_model",
    "profile",
    "radius_models",
    "role_model",
    "session_model",
    "time_policy_model",
    "topology",
    "user_model",
]
