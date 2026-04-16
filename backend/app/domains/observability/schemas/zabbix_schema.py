
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, IPvAnyAddress

from app.domains.radius.models import SnmpVersion

# ==============================================================================
# ZABBIX INTEGRATION SCHEMAS
# ==============================================================================


class ZabbixHostPayload(BaseModel):
    """
    Payload to sync a Host to Zabbix (handled by Go Engine).
    Maps NMS `Nas` model to Zabbix Host API structure.
    """

    model_config = ConfigDict(extra="ignore")

    host: str = Field(..., description="Hostname or IP (Unique Identifier in Zabbix).")
    name: str = Field(..., description="Visible Name.")
    ip_address: IPvAnyAddress = Field(..., description="Interface IP.")

    # SNMP Configuration
    snmp_version: SnmpVersion = Field(default=SnmpVersion.V2C)
    snmp_community: str | None = Field(
        default=None,
        description="Community String (Masked in logs).",
    )
    snmp_port: int = Field(default=161)

    # Context
    groups: list[str] = Field(
        default_factory=list,
        description="List of Host Group Names/IDs.",
    )
    templates: list[str] = Field(
        default_factory=list,
        description="List of Template Names/IDs.",
    )
    inventory: dict[str, Any] = Field(
        default_factory=dict,
        description="Inventory fields (location, os, etc).",
    )


class ZabbixEventPayload(BaseModel):
    """
    Payload received from Zabbix Webhook (via FastAPI).
    """

    model_config = ConfigDict(extra="ignore")

    event_id: int = Field(..., description="Zabbix Event ID.")
    trigger_id: int = Field(..., description="Zabbix Trigger ID.")

    host_name: str = Field(..., description="Name of the host in Zabbix.")
    host_ip: IPvAnyAddress | None = Field(default=None)

    severity: int = Field(..., description="Severity level (0-5).")
    message: str = Field(..., description="Event message/description.")
    timestamp: int = Field(..., description="Unix timestamp of the event.")

    # Optional Context injected by Zabbix Macro
    tags: dict[str, str] = Field(default_factory=dict)
