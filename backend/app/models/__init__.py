# ============================================================================
# [CRITICAL] Import ALL models here for Alembic autogenerate detection
# These imports register the models with SQLModel.metadata
# ============================================================================
# DO NOT REMOVE ANY IMPORTS - All models MUST be imported for schema generation
# ============================================================================

# Academic Domain
from app.domains.academic.models import academic, graduate_model, organization, profile

# Analytics Domain (26+ tables)
from app.domains.analytics.models import (
    analytics_meta_model,
    analytics_model,
    dashboard_model,
)

# Automation & Config
from app.domains.automation.models import automation_model, escalation_model

# Billing Domain
from app.domains.billing.models import billing, payment

# Config Domain
from app.domains.config import models as config_models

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
from app.domains.topology.models import device_access_model, location_model, topology

# [LINTING] F401: Mark all imports as intentional re-exports for Alembic
__all__ = [
    # Academic
    "academic",
    # Analytics
    "analytics_meta_model",
    "analytics_model",
    # Observability
    "audit_model",
    # Automation
    "automation_model",
    # Billing
    "billing",
    # Config
    "config_models",
    # Security
    "consent_model",
    "dashboard_model",
    # Topology
    "device_access_model",
    "escalation_model",
    "graduate_model",
    # Hotspot
    "hotspot",
    # IPAM
    "ipam",
    "location_model",
    "monitoring_model",
    "organization",
    # Identity
    "password_model",
    "payment",
    # Policy
    "policy_model",
    "profile",
    # Radius
    "radius_models",
    "role_model",
    "session_model",
    "time_policy_model",
    "topology",
    "user_model",
]
