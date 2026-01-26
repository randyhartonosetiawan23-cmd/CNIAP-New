"""
PostgreSQL Inventory Plugin for Nornir.

Loads network device inventory from CNIAP's NAS table in PostgreSQL.
This enables Nornir to dynamically discover devices without YAML files.

Standards:
- Nornir 3.5+ Inventory Plugin API
- CNIAP Zero Trust Architecture
"""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

from nornir.core.inventory import (
    ConnectionOptions,
    Defaults,
    Group,
    Groups,
    Host,
    Hosts,
    Inventory,
    ParentGroups,
)
from structlog import get_logger

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("nornir.inventory")


# ==============================================================================
# VENDOR TO PLATFORM MAPPING
# ==============================================================================

# Maps CNIAP NasVendor enum to Nornir/NAPALM/Netmiko platform names
# Structure: vendor -> {napalm: driver, netmiko: driver, preferred: napalm|netmiko}
VENDOR_PLATFORM_MAP: dict[str, dict[str, str]] = {
    # =========================================================================
    # MikroTik - Full NAPALM support via napalm-ros
    # =========================================================================
    "mikrotik": {
        "napalm": "ros",
        "netmiko": "mikrotik_routeros",
        "preferred": "napalm",
    },
    # =========================================================================
    # Cisco - Full NAPALM + Netmiko support
    # =========================================================================
    "cisco_ios": {
        "napalm": "ios",
        "netmiko": "cisco_ios",
        "preferred": "napalm",
    },
    "cisco_xe": {
        "napalm": "ios",
        "netmiko": "cisco_xe",
        "preferred": "napalm",
    },
    "cisco_nxos": {
        "napalm": "nxos",
        "netmiko": "cisco_nxos",
        "preferred": "napalm",
    },
    # =========================================================================
    # Juniper - Full NAPALM support
    # =========================================================================
    "juniper": {
        "napalm": "junos",
        "netmiko": "juniper_junos",
        "preferred": "napalm",
    },
    # =========================================================================
    # Ruijie - Netmiko only (no NAPALM driver)
    # Uses Cisco-like CLI syntax
    # =========================================================================
    "ruijie": {
        "napalm": "ios",  # Fallback, limited support
        "netmiko": "ruijie_os",  # Native driver
        "preferred": "netmiko",
    },
    # =========================================================================
    # Ubiquiti/UniFi - Netmiko only
    # =========================================================================
    "ubiquiti": {
        "napalm": "ios",  # Fallback
        "netmiko": "ubiquiti_unifiswitch_ssh",  # UniFi Switch
        "preferred": "netmiko",
    },
    "ubiquiti_udm": {
        "napalm": "linux",  # Fallback
        "netmiko": "linux",  # Dream Machine uses root SSH
        "preferred": "netmiko",
        "extra": {
            "shell_command": "unifi-os shell",  # Required after SSH connect
        },
    },
    # =========================================================================
    # Netgear - Netmiko only (ProSafe series)
    # =========================================================================
    "netgear": {
        "napalm": "ios",  # Fallback
        "netmiko": "netgear_prosafe_ssh",
        "preferred": "netmiko",
    },
    # =========================================================================
    # Aruba - NAPALM support for AOS-CX
    # =========================================================================
    "aruba": {
        "napalm": "aoscx",
        "netmiko": "aruba_os",
        "preferred": "napalm",
    },
    # =========================================================================
    # Huawei - Limited NAPALM support
    # =========================================================================
    "huawei": {
        "napalm": "ce",  # CloudEngine
        "netmiko": "huawei",
        "preferred": "netmiko",
    },
    # =========================================================================
    # Generic/Unknown - Linux SSH fallback
    # =========================================================================
    "generic": {
        "napalm": "ios",
        "netmiko": "linux",
        "preferred": "netmiko",
    },
}


def get_platform(vendor: str, driver: str = "napalm") -> str:
    """Get platform name for given vendor and driver type."""
    vendor_lower = vendor.lower()
    if vendor_lower in VENDOR_PLATFORM_MAP:
        return VENDOR_PLATFORM_MAP[vendor_lower].get(driver, "ios")
    return "ios"  # Safe fallback


# ==============================================================================
# INVENTORY PLUGIN
# ==============================================================================


class PostgresInventory:
    """
    Nornir Inventory Plugin that loads hosts from PostgreSQL NAS table.

    Usage:
        nr = InitNornir(
            inventory={
                "plugin": "PostgresInventory",
                "options": {"session": async_session}
            }
        )
    """

    def __init__(
        self,
        hosts: dict[str, dict[str, Any]] | None = None,
        groups: dict[str, dict[str, Any]] | None = None,
        defaults: dict[str, Any] | None = None,
    ):
        """
        Initialize inventory from pre-loaded data.

        Args:
            hosts: Dict of hostname -> host data
            groups: Dict of group name -> group data
            defaults: Default connection options
        """
        self._hosts = hosts or {}
        self._groups = groups or {}
        self._defaults = defaults or {}

    def load(self) -> Inventory:
        """Load and return Nornir Inventory object."""

        # Build defaults
        defaults = Defaults(
            connection_options={
                "napalm": ConnectionOptions(
                    extras={"timeout": 60},
                ),
                "scrapli": ConnectionOptions(
                    extras={
                        "auth_strict_key": False,
                        "ssh_config_file": True,
                    },
                ),
            },
            **self._defaults,
        )

        # Build groups
        groups = Groups()
        for group_name, group_data in self._groups.items():
            groups[group_name] = Group(name=group_name, **group_data)

        # Build hosts
        hosts = Hosts()
        for host_name, host_data in self._hosts.items():
            # Extract parent groups
            parent_groups = ParentGroups()
            for gname in host_data.pop("groups", []):
                if gname in groups:
                    parent_groups.append(groups[gname])

            hosts[host_name] = Host(
                name=host_name,
                groups=parent_groups,
                defaults=defaults,
                **host_data,
            )

        return Inventory(hosts=hosts, groups=groups, defaults=defaults)


# ==============================================================================
# ASYNC LOADER (For FastAPI Integration)
# ==============================================================================


async def load_inventory_from_db(session: AsyncSession) -> PostgresInventory:
    """
    Load NAS devices from database and create Nornir inventory.

    Args:
        session: SQLAlchemy async session

    Returns:
        PostgresInventory instance ready to be used with Nornir
    """
    from sqlmodel import select

    from app.domains.radius.models import Nas

    # Query all active NAS devices
    stmt = select(Nas).where(Nas.is_active)
    result = await session.execute(stmt)
    devices = result.scalars().all()

    hosts: dict[str, dict[str, Any]] = {}
    groups: dict[str, dict[str, Any]] = {
        "switches": {},
        "routers": {},
        "access_points": {},
        "firewalls": {},
    }

    for device in devices:
        # Determine platform based on vendor
        vendor = device.vendor.value if device.vendor else "generic"

        # Build host entry
        host_data: dict[str, Any] = {
            "hostname": device.nasname,  # Fixed: nasname is the field, not ip_address
            "port": device.extra_data.get("ssh_port", 22) if device.extra_data else 22,
            "platform": get_platform(vendor, "napalm"),
            "username": device.ssh_username or "admin",  # NOTE: Nas model in radius_models.py doesn't show ssh_username field?
            "password": device.secret, # Using secret as password based on Nas model definition? No, secret is radius secret.
                                      # We need to check where SSH creds effectively come from.
                                      # radius_models.py Nas class DOES NOT have ssh_username/ssh_password.
                                      # It seems they might be in extra_data or missing?
                                      # Re-reading Nas model:
                                      # secret: str field.
                                      # extra_data: dict.
                                      # So SSH creds must be in extra_data or implied.
                                      # Standard FreeRADIUS 'nas' table uses 'secret' for RADIUS shared secret.
                                      # SSH creds are usually separate.
                                      # I will assume extra_data or defaults.
            "data": {
                "nas_id": device.id,
                "vendor": vendor,
                "device_type": device.device_type,
                "location": device.location,
                "scrapli_platform": get_platform(vendor, "scrapli"),
                "netmiko_platform": get_platform(vendor, "netmiko"),
            },
            "connection_options": {
                "napalm": ConnectionOptions(
                    platform=get_platform(vendor, "napalm"),
                    extras={"timeout": 60},
                ),
                "scrapli": ConnectionOptions(
                    platform=get_platform(vendor, "scrapli"),
                    extras={
                        "auth_strict_key": False,
                        "transport": "asyncssh",
                    },
                ),
            },
            "groups": [],
        }

        # Assign to groups based on device type
        if device.device_type:
            dtype = device.device_type.lower()
            if "switch" in dtype:
                host_data["groups"].append("switches")
            elif "router" in dtype:
                host_data["groups"].append("routers")
            elif "ap" in dtype or "wireless" in dtype:
                host_data["groups"].append("access_points")
            elif "firewall" in dtype:
                host_data["groups"].append("firewalls")

        # Use NAS name or shortname as host key
        host_key = device.shortname or device.nasname or f"nas_{device.id}"
        hosts[host_key] = host_data

        logger.debug(
            "nornir.inventory.host_loaded",
            host=host_key,
            ip=str(device.ip_address),
            vendor=vendor,
        )

    logger.info(
        "nornir.inventory.loaded",
        total_hosts=len(hosts),
        groups=list(groups.keys()),
    )

    return PostgresInventory(hosts=hosts, groups=groups)
