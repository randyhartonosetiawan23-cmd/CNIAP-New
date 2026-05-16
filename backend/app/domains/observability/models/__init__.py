# Observability Domain Models
# Registers all observability-related models for Alembic autogenerate

from .audit_model import AdminLoginEvent, AuditLog, AuthAttempt, IPAccessControl
from .monitoring_model import (
    DeviceMetrics,
    DeviceStatus,
    MetricsAggregate,
    MonitoringAlert,
)
from .notification import Notification

__all__ = [
    "AdminLoginEvent",
    "AuditLog",
    "AuthAttempt",
    "DeviceMetrics",
    "DeviceStatus",
    "IPAccessControl",
    "MetricsAggregate",
    "MonitoringAlert",
    "Notification",
]
