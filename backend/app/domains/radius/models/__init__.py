from app.domains.radius.models.coa_audit import CoAAudit, CoAStatus
from app.domains.radius.models.nas_interface import (
    NasInterfaceMonitoring,
    NasInterfaceMonitoringCreate,
    NasInterfaceMonitoringUpdate,
    NasInterfaceMonitoringRead,
    NasInterfaceTelemetry,
    PortMetrics,
    NasPortStatsResponse,
)
from app.domains.radius.models.radius_dictionary import (
    RadiusDictionaryAttribute,
    RadiusDictionaryValue,
)
from app.domains.radius.models.radius_models import (
    EndpointAuthMode,
    Nas,
    NasType,
    NetworkEndpoint,
    RadAcct,
    RadCheck,
    RadGroupCheck,
    RadGroupReply,
    RadIPPool,
    RadiusProfile,
    RadiusProfileAttribute,
    RadiusUserMetadata,
    RadPostAuth,
    RadReply,
    RadUserGroup,
    SnmpVersion,
    TrackingMode,
)
from app.domains.radius.models.radius_qos import RadiusBandwidthProfile

__all__ = [
    "CoAAudit",
    "CoAStatus",
    "EndpointAuthMode",
    "Nas",
    "NasType",
    "NetworkEndpoint",
    "NasInterfaceMonitoring",
    "NasInterfaceMonitoringCreate",
    "NasInterfaceMonitoringUpdate",
    "NasInterfaceMonitoringRead",
    "NasInterfaceTelemetry",
    "PortMetrics",
    "NasPortStatsResponse",
    "RadAcct",
    "RadCheck",
    "RadGroupCheck",
    "RadGroupReply",
    "RadIPPool",
    "RadPostAuth",
    "RadReply",
    "RadUserGroup",
    "RadiusBandwidthProfile",
    "RadiusDictionaryAttribute",
    "RadiusDictionaryValue",
    "RadiusProfile",
    "RadiusProfileAttribute",
    "RadiusUserMetadata",
    "SnmpVersion",
    "TrackingMode",
]


Nas.model_rebuild()
