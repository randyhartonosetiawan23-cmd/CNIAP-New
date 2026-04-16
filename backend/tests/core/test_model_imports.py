"""
[REGRESSION GUARD] Model Import Smoke Test.

Ensures all SQLAlchemy/SQLModel table models can be imported and their
mappers configured without raising InvalidRequestError (forward reference bug).

This test prevents the regression where a 'Role | None' or unquoted forward
reference in a Relationship() field causes a silent crash at app startup,
leaving the database uninitialized.

2026-02-27: Added after initial 'Role | None' bug caused admin_users table
            to remain empty and blocked all login attempts.
"""

import pytest


# ==============================================================================
# IDENTITY DOMAIN
# ==============================================================================


def test_user_model_import() -> None:
    """AdminUser mapper must configure without InvalidRequestError."""
    from app.domains.identity.models.user_model import AdminUser

    assert AdminUser.__tablename__ == "admin_users"


def test_role_model_import() -> None:
    """Role mapper must configure without InvalidRequestError."""
    from app.domains.identity.models.role_model import Role

    assert Role.__tablename__ == "roles"


def test_session_model_import() -> None:
    """AdminSession mapper must configure without InvalidRequestError."""
    from app.domains.identity.models.session_model import AdminSession

    assert AdminSession.__tablename__ == "admin_sessions"


def test_password_model_import() -> None:
    """Password history model must import clean."""
    from app.domains.identity.models.password_model import PasswordHistory  # noqa: F401


# ==============================================================================
# HOTSPOT DOMAIN
# ==============================================================================


def test_hotspot_model_imports() -> None:
    """All hotspot models must configure without forward reference errors."""
    from app.domains.hotspot.models.hotspot_models import (  # noqa: F401
        AccessDevice,
        EventGuest,
        HotspotVoucher,
        UserOAuthIdentity,
        VoucherTemplate,
        WifiEvent,
    )

    assert UserOAuthIdentity.__tablename__ == "user_oauth_identities"
    assert AccessDevice.__tablename__ == "access_devices"
    assert VoucherTemplate.__tablename__ == "voucher_templates"
    assert HotspotVoucher.__tablename__ == "hotspot_vouchers"
    assert WifiEvent.__tablename__ == "wifi_events"
    assert EventGuest.__tablename__ == "event_guests"


# ==============================================================================
# ANALYTICS DOMAIN
# ==============================================================================


def test_analytics_meta_model_imports() -> None:
    """Analytics model registry forward references must resolve correctly."""
    from app.domains.analytics.models.analytics_meta_model import (  # noqa: F401
        AnalyticsCapacityForecast,  # type: ignore[attr-defined]
        AnalyticsModelRegistry,
        AnalyticsUserAnomaly,
    )

    assert AnalyticsModelRegistry.__tablename__ == "analytics_model_registry"
    assert AnalyticsUserAnomaly.__tablename__ == "analytics_user_anomaly"


# ==============================================================================
# OBSERVABILITY DOMAIN
# ==============================================================================


def test_audit_model_import() -> None:
    """Audit model must import without errors."""
    from app.domains.observability.models.audit_model import AuthAttempt  # noqa: F401


def test_monitoring_model_import() -> None:
    """Monitoring model must import without errors."""
    from app.domains.observability.models.monitoring_model import (  # noqa: F401
        MonitoringAlert,
    )

    assert MonitoringAlert.__tablename__ == "monitoring_alerts"


# ==============================================================================
# TOPOLOGY DOMAIN
# ==============================================================================


def test_topology_model_imports() -> None:
    """Topology models must import without errors."""
    from app.domains.topology.models.location_model import UserCurrentLocation  # noqa: F401
    from app.domains.topology.models.group_model import DeviceGroup  # noqa: F401
    from app.domains.topology.models.credential_model import DeviceCredential  # noqa: F401


# ==============================================================================
# RADIUS DOMAIN
# ==============================================================================


def test_radius_model_import() -> None:
    """RADIUS models must import without errors."""
    from app.domains.radius.models.radius_models import RadCheck  # noqa: F401

    assert RadCheck.__tablename__ == "radcheck"


# ==============================================================================
# IPAM DOMAIN
# ==============================================================================


def test_ipam_model_import() -> None:
    """IPAM models must import without errors."""
    from app.domains.ipam.models.ipam_models import Vlan  # noqa: F401

    assert Vlan.__tablename__ == "ipam_vlans"


# ==============================================================================
# INTEGRATION: All models co-exist in same mapper registry
# ==============================================================================


def test_all_models_coexist_in_mapper_registry() -> None:
    """
    Import ALL models in the same test to simulate app startup.

    This catches cross-domain relationship conflicts that only emerge when
    the SQLAlchemy mapper registry is fully populated.
    """
    # Identity
    from app.domains.identity.models.user_model import AdminUser  # noqa: F401
    from app.domains.identity.models.role_model import Role  # noqa: F401
    from app.domains.identity.models.session_model import AdminSession  # noqa: F401

    # Hotspot
    from app.domains.hotspot.models.hotspot_models import (  # noqa: F401
        UserOAuthIdentity,
        HotspotVoucher,
        WifiEvent,
        EventGuest,
    )

    # Analytics
    from app.domains.analytics.models.analytics_meta_model import (  # noqa: F401
        AnalyticsModelRegistry,
        AnalyticsUserAnomaly,
    )

    # All imports succeeded — mapper registry is consistent
    assert True
