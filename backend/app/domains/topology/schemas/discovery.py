"""Network Discovery Schemas."""

from __future__ import annotations

from pydantic import BaseModel, Field


class DiscoveryScanRequest(BaseModel):
    """Request to start a network discovery scan."""

    cidr: str = Field(..., description="CIDR notation (e.g., 192.168.1.0/24)")
    snmp_community: str = Field(default="public", description="SNMP community string")
    snmp_version: str = Field(default="2c", description="SNMP version (1, 2c, 3)")


class DiscoveryScanResponse(BaseModel):
    """Response from starting a scan."""

    request_id: str = Field(..., description="Unique scan request ID")
    status: str = Field(default="queued", description="Scan status")
    message: str = Field(..., description="Human-readable message")


class SNMPDeviceInfo(BaseModel):
    """SNMP device information."""

    ip: str
    status: str  # online, offline, error
    sys_descr: str | None = None
    sys_name: str | None = None
    sys_uptime: int | None = None
    sys_contact: str | None = None
    sys_location: str | None = None
    error: str | None = None


class DiscoveryScanResult(BaseModel):
    """Result of a discovery scan."""

    request_id: str
    status: str  # completed, processing, error
    total_hosts: int
    discovered_devices: list[SNMPDeviceInfo]


class DevicePromoteRequest(BaseModel):
    """Request to promote discovered device to NAS."""

    ip: str
    shortname: str = Field(..., description="NAS short name")
    secret: str = Field(..., description="RADIUS shared secret")
    description: str | None = None
    nas_type: str = Field(default="other", description="NAS type")
