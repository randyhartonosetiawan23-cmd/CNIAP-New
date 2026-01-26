# ruff: noqa: I001
"""
Unified Model Registry - CNIAP Backend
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

# 3. Radius Models (Loaded after Topology & IPAM)
from app.domains.radius.models import radius_models  # noqa: F401
from app.domains.radius.models import radius_qos  # noqa: F401

# 4. Identity Models (Core Access)
from app.domains.identity.models import user_model  # noqa: F401
from app.domains.identity.models import auth_event  # noqa: F401

# 5. Hotspot Models
from app.domains.hotspot.models import hotspot_models  # noqa: F401

# 6. Analytics Models
from app.domains.analytics.models import event_models  # noqa: F401
from app.domains.analytics.models import aggregation_models  # noqa: F401

# 7. Billing
from app.domains.billing.models import billing  # noqa: F401
from app.domains.billing.models import payment  # noqa: F401

# 8. Policy
from app.domains.policy.models import policy  # noqa: F401
from app.domains.policy.models import policy_group  # noqa: F401
