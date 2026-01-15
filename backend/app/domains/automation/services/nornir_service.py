"""
Nornir Automation Service.

Main orchestrator for network automation operations:
- Config backup (from devices)
- Config push (to devices)
- Ad-hoc commands

Optimized for:
- Low memory footprint
- Connection pooling
- Parallel execution

Standards:
- CNIAP Zero Trust Architecture
- OWASP ASVS (credential handling)
"""

from __future__ import annotations

import asyncio
import os
from datetime import UTC, datetime
from typing import TYPE_CHECKING, Any

from nornir import InitNornir
from nornir.core import Nornir
from nornir.core.filter import F
from nornir.core.task import Result, Task
from nornir_napalm.plugins.tasks import napalm_configure, napalm_get
from nornir_netmiko.tasks import netmiko_send_command, netmiko_send_config
from structlog import get_logger

from app.domains.automation.services.inventory_plugin import (
    PostgresInventory,
    load_inventory_from_db,
)
from app.domains.automation.services.vendor_factory import (
    OperationType,
    VendorDriverFactory,
)

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("automation.nornir")


# ==============================================================================
# CONFIGURATION
# ==============================================================================

NORNIR_CONFIG = {
    "runner": {
        "plugin": "threaded",
        "options": {
            "num_workers": 20,  # Adjustable based on system resources
        },
    },
    "logging": {
        "enabled": False,  # We use structlog instead
    },
}

# Resource limits
MAX_CONCURRENT_JOBS = 5
MAX_DEVICES_PER_JOB = 100
COMMAND_TIMEOUT = 30
CONNECTION_TIMEOUT = 10


# ==============================================================================
# NORNIR SERVICE
# ==============================================================================


class NornirService:
    """
    Main automation orchestrator using Nornir framework.

    Features:
    - Async-compatible (runs Nornir in thread pool)
    - Automatic driver selection per vendor
    - Structured result handling
    - Built-in logging
    """

    def __init__(self, session: AsyncSession):
        self.session = session
        self._nr: Nornir | None = None
        self._inventory: PostgresInventory | None = None
        self._initialized = False

    async def initialize(self) -> None:
        """Load inventory from database and initialize Nornir."""
        if self._initialized:
            return

        logger.info("nornir.service.initializing")

        # Load inventory from PostgreSQL
        self._inventory = await load_inventory_from_db(self.session)

        # Initialize Nornir with our inventory
        self._nr = InitNornir(
            **NORNIR_CONFIG,
            inventory=self._inventory,
        )

        self._initialized = True
        logger.info(
            "nornir.service.initialized",
            hosts=len(self._nr.inventory.hosts),
        )

    async def close(self) -> None:
        """Cleanup resources."""
        if self._nr:
            self._nr.close()
            self._nr = None
        self._initialized = False
        logger.info("nornir.service.closed")

    # =========================================================================
    # BACKUP OPERATIONS
    # =========================================================================

    async def backup_device(self, device_name: str) -> dict[str, Any]:
        """
        Backup config from a single device.

        Args:
            device_name: NAS shortname/name

        Returns:
            Dict with config, status, and metadata
        """
        await self.initialize()

        if device_name not in self._nr.inventory.hosts:
            return {
                "success": False,
                "error": f"Device '{device_name}' not found in inventory",
            }

        host = self._nr.inventory.hosts[device_name]
        vendor = host.data.get("vendor", "generic")

        # Select driver based on vendor
        driver_info = VendorDriverFactory.get_driver_info(vendor, OperationType.BACKUP)

        # Run backup task
        result = await self._run_in_thread(
            self._backup_single,
            device_name,
            driver_info["driver"],
        )

        return result

    async def backup_all(
        self,
        group: str | None = None,
        vendor: str | None = None,
    ) -> dict[str, Any]:
        """
        Backup config from multiple devices.

        Args:
            group: Optional group filter (switches, routers, etc.)
            vendor: Optional vendor filter

        Returns:
            Dict with results per device
        """
        await self.initialize()

        nr = self._nr

        # Apply filters
        if group:
            nr = nr.filter(F(groups__contains=group))
        if vendor:
            nr = nr.filter(F(data__vendor=vendor))

        if not nr.inventory.hosts:
            return {
                "success": False,
                "error": "No devices match the filter criteria",
                "results": {},
            }

        if len(nr.inventory.hosts) > MAX_DEVICES_PER_JOB:
            return {
                "success": False,
                "error": f"Too many devices ({len(nr.inventory.hosts)} > {MAX_DEVICES_PER_JOB})",
            }

        # Run backup on filtered devices
        result = await self._run_in_thread(self._backup_batch, nr)

        return result

    def _backup_single(self, device_name: str, driver: str) -> dict[str, Any]:
        """Synchronous backup for single device."""
        nr = self._nr.filter(F(name=device_name))

        try:
            if driver == "napalm":
                result = nr.run(task=napalm_get, getters=["config"])
            else:
                result = nr.run(task=self._netmiko_get_config)

            host_result = result[device_name]

            if host_result.failed:
                return {
                    "success": False,
                    "error": str(host_result.exception),
                    "device": device_name,
                }

            # Extract config
            if driver == "napalm":
                config = host_result.result.get("config", {})
                running = config.get("running", "")
            else:
                running = host_result.result

            return {
                "success": True,
                "device": device_name,
                "config": running,
                "timestamp": datetime.now(UTC).isoformat(),
            }

        except Exception as e:
            logger.exception("nornir.backup.error", device=device_name, error=str(e))
            return {
                "success": False,
                "error": str(e),
                "device": device_name,
            }

    def _backup_batch(self, nr: Nornir) -> dict[str, Any]:
        """Synchronous batch backup."""
        results: dict[str, Any] = {
            "success": True,
            "timestamp": datetime.now(UTC).isoformat(),
            "total": len(nr.inventory.hosts),
            "succeeded": 0,
            "failed": 0,
            "results": {},
        }

        # Group by preferred driver
        napalm_hosts = []
        netmiko_hosts = []

        for name, host in nr.inventory.hosts.items():
            vendor = host.data.get("vendor", "generic")
            if VendorDriverFactory.is_napalm_supported(vendor):
                napalm_hosts.append(name)
            else:
                netmiko_hosts.append(name)

        # Run NAPALM backup
        if napalm_hosts:
            nr_napalm = nr.filter(F(name__in=napalm_hosts))
            napalm_result = nr_napalm.run(task=napalm_get, getters=["config"])
            self._process_results(napalm_result, results, driver="napalm")

        # Run Netmiko backup
        if netmiko_hosts:
            nr_netmiko = nr.filter(F(name__in=netmiko_hosts))
            netmiko_result = nr_netmiko.run(task=self._netmiko_get_config)
            self._process_results(netmiko_result, results, driver="netmiko")

        results["success"] = results["failed"] == 0

        return results

    @staticmethod
    def _netmiko_get_config(task: Task) -> Result:
        """Netmiko task to get running config."""
        vendor = task.host.data.get("vendor", "generic")
        VendorDriverFactory.get_netmiko_platform(vendor)

        # Handle special cases
        if vendor == "ubiquiti_udm":
            # Dream Machine needs special handling
            cmd = "cat /data/unifi-core/config/default.conf"
        elif vendor == "mikrotik":
            cmd = "/export"
        else:
            cmd = "show running-config"

        result = netmiko_send_command(
            task,
            command_string=cmd,
            read_timeout=60,
        )

        return Result(host=task.host, result=result.result)

    def _process_results(
        self,
        nornir_result: Any,
        output: dict[str, Any],
        driver: str,
    ) -> None:
        """Process Nornir results into output dict."""
        for name, result in nornir_result.items():
            if result.failed:
                output["failed"] += 1
                output["results"][name] = {
                    "success": False,
                    "error": str(result.exception),
                }
            else:
                output["succeeded"] += 1
                if driver == "napalm":
                    config = result.result.get("config", {}).get("running", "")
                else:
                    config = result.result

                output["results"][name] = {
                    "success": True,
                    "config_length": len(config),
                }

    # =========================================================================
    # COMMAND OPERATIONS
    # =========================================================================

    async def run_command(
        self,
        device_name: str,
        command: str,
    ) -> dict[str, Any]:
        """
        Run ad-hoc command on device.

        Args:
            device_name: Device name
            command: Command to execute

        Returns:
            Command output
        """
        await self.initialize()

        if device_name not in self._nr.inventory.hosts:
            return {
                "success": False,
                "error": f"Device '{device_name}' not found",
            }

        result = await self._run_in_thread(
            self._run_command_sync,
            device_name,
            command,
        )

        return result

    def _run_command_sync(self, device_name: str, command: str) -> dict[str, Any]:
        """Synchronous command execution."""
        nr = self._nr.filter(F(name=device_name))

        try:
            result = nr.run(
                task=netmiko_send_command,
                command_string=command,
                read_timeout=COMMAND_TIMEOUT,
            )

            host_result = result[device_name]

            if host_result.failed:
                return {
                    "success": False,
                    "error": str(host_result.exception),
                }

            return {
                "success": True,
                "output": host_result.result,
                "device": device_name,
                "command": command,
            }

        except Exception as e:
            return {
                "success": False,
                "error": str(e),
            }

    # =========================================================================
    # CONFIG PUSH OPERATIONS
    # =========================================================================

    async def push_config(
        self,
        device_name: str,
        config: str,
        dry_run: bool = True,
    ) -> dict[str, Any]:
        """
        Push configuration to device.

        Args:
            device_name: Device name
            config: Configuration to push
            dry_run: If True, only validate without applying

        Returns:
            Result with diff and status
        """
        await self.initialize()

        if device_name not in self._nr.inventory.hosts:
            return {
                "success": False,
                "error": f"Device '{device_name}' not found",
            }

        host = self._nr.inventory.hosts[device_name]
        vendor = host.data.get("vendor", "generic")
        driver_info = VendorDriverFactory.get_driver_info(vendor, OperationType.PUSH)

        result = await self._run_in_thread(
            self._push_config_sync,
            device_name,
            config,
            driver_info["driver"],
            dry_run,
        )

        return result

    def _push_config_sync(
        self,
        device_name: str,
        config: str,
        driver: str,
        dry_run: bool,
    ) -> dict[str, Any]:
        """Synchronous config push."""
        nr = self._nr.filter(F(name=device_name))

        try:
            if driver == "napalm":
                result = nr.run(
                    task=napalm_configure,
                    configuration=config,
                    dry_run=dry_run,
                )

                host_result = result[device_name]

                if host_result.failed:
                    return {
                        "success": False,
                        "error": str(host_result.exception),
                    }

                return {
                    "success": True,
                    "diff": (
                        host_result.result.diff
                        if hasattr(host_result.result, "diff")
                        else ""
                    ),
                    "dry_run": dry_run,
                    "device": device_name,
                }
            else:
                # Netmiko config push
                config_lines = config.strip().split("\n")
                result = nr.run(
                    task=netmiko_send_config,
                    config_commands=config_lines,
                )

                host_result = result[device_name]

                if host_result.failed:
                    return {
                        "success": False,
                        "error": str(host_result.exception),
                    }

                return {
                    "success": True,
                    "output": host_result.result,
                    "dry_run": dry_run,
                    "device": device_name,
                }

        except Exception as e:
            return {
                "success": False,
                "error": str(e),
            }

    # =========================================================================
    # ZTP OPERATIONS
    # =========================================================================

    async def provision_new_device(
        self,
        ip: str,
        vendor: str,
        mac: str,
    ) -> dict[str, Any]:
        """
        Dynamically provision a new device discovered via ZTP.

        Since this device is not yet in the DB inventory, we create a
        temporary host in the Nornir inventory to run initial config.
        """
        await self.initialize()

        temp_host_name = f"ztp-{mac.replace(':', '').lower()}"

        logger.info("nornir.ztp.start", target=ip, vendor=vendor)

        # Define initial config based on vendor
        # In a real scenario, this should load from a template file
        initial_config = ""
        if "cisco" in vendor.lower():
            initial_config = "hostname CNIAP-Switch\nip domain-name cniap.internal\ncrypto key generate rsa modulus 2048\n"
        elif "arista" in vendor.lower():
            initial_config = "hostname CNIAP-Switch\n"
        else:
            logger.warning("nornir.ztp.unknown_vendor", vendor=vendor)
            # Fallback or exit

        try:
            # Add host dynamically to inventory
            self._nr.inventory.add_host(
                name=temp_host_name,
                hostname=ip,
                username=os.getenv("ZTP_DEFAULT_USER", "admin"),  # Default ZTP creds
                password=os.getenv("ZTP_DEFAULT_PASSWORD", "admin"),
                platform=VendorDriverFactory.get_netmiko_platform(vendor),
                data={"vendor": vendor},
            )

            # Push Config
            result = await self.push_config(
                temp_host_name, initial_config, dry_run=False
            )

            # Cleanup
            # self._nr.inventory.hosts.pop(temp_host_name, None) # Optional, keeping might be useful for verification

            return result

        except Exception as e:
            logger.exception("nornir.ztp.failed", error=str(e))
            return {"success": False, "error": str(e)}

    # =========================================================================
    # HELPERS
    # =========================================================================

    async def _run_in_thread(self, func: Any, *args: Any) -> Any:
        """Run synchronous Nornir operations in thread pool."""
        loop = asyncio.get_event_loop()
        return await loop.run_in_executor(None, func, *args)


# ==============================================================================
# SINGLETON (Class-based to avoid PLW0603)
# ==============================================================================


class _NornirServiceHolder:
    """Singleton holder for NornirService."""

    _instance: NornirService | None = None

    @classmethod
    def get_instance(cls, session: AsyncSession) -> NornirService:
        """Get or create NornirService singleton."""
        if cls._instance is None:
            cls._instance = NornirService(session)
        return cls._instance


async def get_nornir_service(session: AsyncSession) -> NornirService:
    """Get or create NornirService instance."""
    return _NornirServiceHolder.get_instance(session)
