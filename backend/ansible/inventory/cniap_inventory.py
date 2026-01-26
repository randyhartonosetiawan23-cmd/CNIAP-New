#!/usr/bin/env python3
"""
CNIAP Dynamic Inventory for AWX/Ansible.

Fetches network devices from CNIAP API and generates Ansible inventory.
Groups devices by vendor and location.

Usage:
    python cniap_inventory.py --list
    python cniap_inventory.py --host <hostname>

Environment Variables:
    CNIAP_API_URL: Base URL of CNIAP API (default: http://localhost:8000)
    CNIAP_API_TOKEN: API token for authentication
"""

import argparse
import json
import os
import sys
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

CNIAP_API_URL = os.environ.get("CNIAP_API_URL", "http://localhost:8000")
CNIAP_API_TOKEN = os.environ.get("CNIAP_API_TOKEN", "")


def get_devices() -> list[dict]:
    """Fetch devices from CNIAP API."""
    url = f"{CNIAP_API_URL}/api/v1/topology/nas"

    headers = {
        "Accept": "application/json",
    }

    if CNIAP_API_TOKEN:
        headers["Authorization"] = f"Bearer {CNIAP_API_TOKEN}"

    try:
        request = Request(url, headers=headers)  # noqa: S310
        with urlopen(request, timeout=30) as response:  # noqa: S310
            data = json.loads(response.read().decode())
            return data if isinstance(data, list) else data.get("items", [])
    except HTTPError as e:
        print(f"HTTP Error: {e.code}", file=sys.stderr)  # noqa: T201
        return []
    except URLError as e:
        print(f"URL Error: {e.reason}", file=sys.stderr)  # noqa: T201
        return []


def build_inventory() -> dict[str, Any]:
    """Build Ansible inventory from CNIAP devices."""
    devices = get_devices()

    inventory: dict[str, Any] = {
        "_meta": {"hostvars": {}},
        "all": {"children": ["network_devices"]},
        "network_devices": {"children": []},
    }

    # Vendor groups
    vendor_groups: dict[str, list[str]] = {}
    # Location groups
    location_groups: dict[str, list[str]] = {}

    for device in devices:
        hostname = device.get("shortname") or device.get("name", "unknown")
        ip = device.get("ip_address") or device.get("nasname", "")
        vendor = device.get("vendor", "unknown").lower().replace(" ", "_")
        location = device.get("location", "unknown").lower().replace(" ", "_")

        if not hostname or not ip:
            continue

        # Add hostvars
        inventory["_meta"]["hostvars"][hostname] = {
            "ansible_host": ip,
            "ansible_port": device.get("extra_data", {}).get("ssh_port", 22),
            "ansible_network_os": map_vendor_to_network_os(vendor),
            "cniap_id": device.get("id"),
            "cniap_vendor": vendor,
            "cniap_model": device.get("model"),
            "cniap_secret": device.get("secret"),  # For RADIUS integration
        }

        # Build vendor group
        vendor_group = f"vendor_{vendor}"
        if vendor_group not in vendor_groups:
            vendor_groups[vendor_group] = []
        vendor_groups[vendor_group].append(hostname)

        # Build location group
        if location:
            location_group = f"location_{location}"
            if location_group not in location_groups:
                location_groups[location_group] = []
            location_groups[location_group].append(hostname)

    # Add vendor groups
    for group_name, hosts in vendor_groups.items():
        inventory[group_name] = {"hosts": hosts}
        inventory["network_devices"]["children"].append(group_name)

    # Add location groups
    for group_name, hosts in location_groups.items():
        inventory[group_name] = {"hosts": hosts}
        if group_name not in inventory["network_devices"]["children"]:
            inventory["all"]["children"].append(group_name)

    return inventory


def map_vendor_to_network_os(vendor: str) -> str:
    """Map CNIAP vendor to Ansible network_os."""
    vendor_map = {
        "cisco": "cisco.ios.ios",
        "cisco_ios": "cisco.ios.ios",
        "cisco_nxos": "cisco.nxos.nxos",
        "cisco_iosxr": "cisco.iosxr.iosxr",
        "juniper": "junipernetworks.junos.junos",
        "junos": "junipernetworks.junos.junos",
        "arista": "arista.eos.eos",
        "mikrotik": "community.routeros.routeros",
        "routeros": "community.routeros.routeros",
        "huawei": "community.network.ce",
        "fortinet": "fortinet.fortios.fortios",
    }
    return vendor_map.get(vendor.lower(), "ansible.netcommon.network_cli")


def get_host(hostname: str) -> dict:
    """Get hostvars for a specific host."""
    inventory = build_inventory()
    return inventory["_meta"]["hostvars"].get(hostname, {})


def main() -> None:
    parser = argparse.ArgumentParser(description="CNIAP Dynamic Inventory")
    parser.add_argument("--list", action="store_true", help="List all hosts")
    parser.add_argument("--host", help="Get host variables")

    args = parser.parse_args()

    if args.list:
        inventory = build_inventory()
        print(json.dumps(inventory, indent=2))  # noqa: T201
    elif args.host:
        hostvars = get_host(args.host)
        print(json.dumps(hostvars, indent=2))  # noqa: T201
    else:
        parser.print_help()
        sys.exit(1)


if __name__ == "__main__":
    main()
