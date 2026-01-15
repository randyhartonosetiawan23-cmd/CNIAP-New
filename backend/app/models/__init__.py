# ============================================================================
# [CRITICAL] Import ALL models here for Alembic autogenerate detection
# These imports register the models with SQLModel.metadata
# ============================================================================
# DO NOT REMOVE ANY IMPORTS - All models MUST be imported for schema generation
# ============================================================================

# Academic Domain
from app.domains.academic.models import academic, graduate_model, organization, profile

# Analytics Domain (26+ tables)
from app.domains.ai.models.ai_core_models import AnomalyEvent
from app.domains.analytics.models import (
    analytics_meta_model,
    dashboard_model,
    event_models,
)

# Automation & Config
from app.domains.automation.models import automation_model, escalation_model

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

# Radius Domain
from app.domains.radius import models as radius_models

# Security Domain
from app.domains.security.models import consent_model

# Topology Domain
from app.domains.topology.models import (
    credential_model,
    device_access_model,
    location_model,
    topology,
)

# [LINTING] F401: Mark all imports as intentional re-exports for Alembic
__all__ = [
    "AnomalyEvent",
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
