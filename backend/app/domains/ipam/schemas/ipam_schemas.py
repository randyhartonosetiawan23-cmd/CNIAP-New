# [DATE: 2026-07-19] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Resolve IPAM schema timestamp fields at runtime.
# REASON  : Pydantic 2.13 requires schema field types while generating OpenAPI.
# IMPACT  : IPAM OpenAPI metadata; IPAM JSON contracts unchanged.
# REF     : none

import ipaddress
import re
from datetime import datetime

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)

from app.core.validators import is_valid_cidr, normalize_mac, validate_ip
from app.domains.ipam.models.ipam_models import (
    IPAddressStatus,
    SecurityZone,
    VlanCategory,
)

# ==============================================================================
# VLAN SCHEMAS
# ==============================================================================


class VlanBase(BaseModel):
    """Shared properties for VLAN.
    """

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    vid: int = Field(
        ...,
        ge=1,
        le=4094,
        description="VLAN ID (1-4094).",
    )
    name: str = Field(
        ...,
        min_length=2,
        max_length=64,
        pattern=r"^[a-zA-Z0-9_\-\s\.]+$",
        description="Nama VLAN (mis. 'Staff-WiFi').",
    )
    description: str | None = Field(default=None, max_length=200)

    category: VlanCategory = Field(default=VlanCategory.OTHER)
    site_id: int | None = Field(default=None, description="Site ID (NULL = Global).")

    tags: list[str] = Field(default_factory=list)
    is_active: bool = True

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        return v.strip()

    @field_validator("tags")
    @classmethod
    def normalize_tags(cls, v: list[str]) -> list[str]:
        cleaned = []
        for tag in v:
            t = tag.strip().lower()
            if not t:
                continue
            if not re.match(r"^[a-z0-9\-_]+$", t):
                msg = f"Tag '{t}' contains invalid characters."
                raise ValueError(msg)
            cleaned.append(t)
        return sorted(set(cleaned))


class VlanCreate(VlanBase):
    pass


class VlanUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    vid: int | None = Field(default=None, ge=1, le=4094)
    name: str | None = Field(
        default=None,
        min_length=2,
        max_length=64,
        pattern=r"^[a-zA-Z0-9_\-\s\.]+$",
    )
    description: str | None = Field(default=None, max_length=200)
    category: VlanCategory | None = None
    site_id: int | None = None
    tags: list[str] | None = None
    is_active: bool | None = None

    @field_validator("tags")
    @classmethod
    def normalize_tags(cls, v: list[str] | None) -> list[str] | None:
        if v is None:
            return None
        return VlanBase.normalize_tags(v)


class VlanRead(VlanBase):
    id: int
    is_deleted: bool
    version: int

    created_at: datetime
    updated_at: datetime | None = None
    created_by: str | None = None
    updated_by: str | None = None

    model_config = ConfigDict(from_attributes=True)


# ==============================================================================
# SUBNET SCHEMAS
# ==============================================================================


class SubnetBase(BaseModel):
    """Shared properties for Subnet.
    Input validation ensures valid CIDR and IP logic.
    """

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: str = Field(..., min_length=3, max_length=64)
    cidr: str = Field(
        ...,
        description="Network CIDR (e.g., 203.0.113.0/24).",
    )
    gateway: str | None = Field(
        default=None,
        description="Gateway IP inside the subnet.",
    )

    security_zone: SecurityZone = Field(default=SecurityZone.TRUSTED)
    vlan_id: int | None = None
    site_id: int | None = None

    description: str | None = Field(default=None, max_length=200)

    # DHCP Params
    dhcp_start: str | None = None
    dhcp_end: str | None = None
    dns_servers: list[str] = Field(default_factory=list)

    is_monitored: bool = Field(
        default=False,
        description="Enable Rust Engine Ping/SNMP Scanning.",
    )

    tags: list[str] = Field(default_factory=list)

    @field_validator("cidr")
    @classmethod
    def validate_cidr(cls, v: str) -> str:
        if not is_valid_cidr(v):
            msg = f"Invalid CIDR: {v}"
            raise ValueError(msg)
        return v

    @field_validator("gateway", "dhcp_start", "dhcp_end")
    @classmethod
    def validate_ip(cls, v: str | None) -> str | None:
        if not v:
            return None
        if not validate_ip(v):
            msg = f"Invalid IP address: {v}"
            raise ValueError(msg)
        return v

    @field_validator("dns_servers")
    @classmethod
    def validate_dns_list(cls, v: list[str]) -> list[str]:
        cleaned = []
        for ip in v:
            if validate_ip(ip):
                cleaned.append(ip)
            else:
                msg = f"Invalid DNS IP: {ip}"
                raise ValueError(msg)
        return cleaned

    @model_validator(mode="after")
    def validate_subnet_logic(self) -> SubnetBase:
        # Pydantic-level logic check (similar to Model, but for early feedback)
        # Note: We duplicate some model logic here for faster API feedback.
        try:
            net = ipaddress.ip_network(self.cidr, strict=False)
        except ValueError:
            return self

        # Helper to check IP in Network
        def check_in_net(ip_str: str, label: str) -> None:
            if not ip_str:
                return
            ip = ipaddress.ip_address(ip_str)
            if ip not in net:
                msg = f"{label} {ip_str} not in subnet {self.cidr}"
                raise ValueError(msg)

        check_in_net(self.gateway, "Gateway")
        check_in_net(self.dhcp_start, "DHCP Start")
        check_in_net(self.dhcp_end, "DHCP End")

        return self


class SubnetCreate(SubnetBase):
    pass


class SubnetUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: str | None = Field(default=None, min_length=3, max_length=64)
    gateway: str | None = None
    security_zone: SecurityZone | None = None
    vlan_id: int | None = None
    site_id: int | None = None
    description: str | None = Field(default=None, max_length=200)

    dhcp_start: str | None = None
    dhcp_end: str | None = None
    dns_servers: list[str] | None = None

    is_monitored: bool | None = None

    tags: list[str] | None = None

    # CIDR usually immutable after creation to avoid complex migration logic
    # but strictly speaking strict update is possible. For safety, we keep implicit here.


class SubnetRead(SubnetBase):
    id: int

    # Calculated Stats
    total_hosts: int | None
    used_hosts: int
    utilization_pct: float

    is_deleted: bool
    version: int

    created_at: datetime
    updated_at: datetime | None = None
    created_by: str | None = None
    updated_by: str | None = None

    model_config = ConfigDict(from_attributes=True)


# ==============================================================================
# IP ADDRESS SCHEMAS
# ==============================================================================


class IPAddressBase(BaseModel):
    """Shared properties for IP Address.
    """

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    address: str = Field(..., description="IPv4/IPv6 Address.")
    subnet_id: int = Field(..., description="ID Subnet parent.")

    status: IPAddressStatus = Field(default=IPAddressStatus.AVAILABLE)

    hostname: str | None = Field(default=None, max_length=100)
    mac_address: str | None = Field(default=None, max_length=17)
    description: str | None = Field(default=None, max_length=200)

    device_id: int | None = Field(default=None, description="Linked Device Inventory.")

    @field_validator("address")
    @classmethod
    def validate_ip(cls, v: str) -> str:
        if not validate_ip(v):
            msg = f"Invalid IP: {v}"
            raise ValueError(msg)
        return v

    @field_validator("mac_address")
    @classmethod
    def validate_mac(cls, v: str | None) -> str | None:
        if v is None:
            return None
        normalized = normalize_mac(v)
        if not normalized:
            msg = "Invalid MAC Address format."
            raise ValueError(msg)
        return normalized


class IPAddressCreate(IPAddressBase):
    pass


class IPAddressUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    status: IPAddressStatus | None = None
    hostname: str | None = Field(default=None, max_length=100)
    mac_address: str | None = Field(default=None, max_length=17)
    description: str | None = Field(default=None, max_length=200)
    device_id: int | None = None

    # Address/Subnet usually immutable or handled via special migration

    @field_validator("mac_address")
    @classmethod
    def validate_mac(cls, v: str | None) -> str | None:
        return IPAddressBase.validate_mac(v)


class IPAddressRead(IPAddressBase):
    id: int
    last_seen: datetime | None = None

    created_at: datetime
    updated_at: datetime | None = None

    model_config = ConfigDict(from_attributes=True)
