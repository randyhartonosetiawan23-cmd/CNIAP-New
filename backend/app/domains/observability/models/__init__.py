# Observability Domain Models
# Registers all observability-related models for Alembic autogenerate

from .audit_model import AdminLoginEvent, AuditLog, AuthAttempt, IPAccessControl
from .monitoring_model import (
    DeviceMetrics,
    DeviceStatus,
    MetricsAggregate,
    MonitoringAlert,
)
from .nas_outage_model import (
    NasOutageAnnotation,
    NasOutageIncident,
    NasOutageServiceImpact,
    NasStatusEvent,
    ServiceCatalog,
    ServiceNasDependency,
)
from .notification import Notification

__all__ = [
     AdminLoginEvent,
    AuditLog,
    AuthAttempt,
    DeviceMetrics,
    DeviceStatus,
    IPAccessControl,
    MetricsAggregate,
    MonitoringAlert,
    NasOutageAnnotation,
    NasOutageIncident,
    NasOutageServiceImpact,
    NasStatusEvent,
    Notification,
    ServiceCatalog,
    ServiceNasDependency,
]
