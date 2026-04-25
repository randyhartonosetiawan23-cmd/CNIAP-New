"""
Cisco IOS Integration Module
----------------------------
API client for provisioning and managing Cisco IOS/IOS-XE network devices.
"""

import asyncio
from typing import Any

from structlog import get_logger

try:
    from netmiko import ConnectHandler
    from netmiko.exceptions import (
        NetmikoAuthenticationException,
        NetmikoTimeoutException,
    )

    HAS_NETMIKO = True
except ImportError:
    HAS_NETMIKO = False

logger = get_logger("integrations.cisco_ios")


class CiscoIOSClient:
    """
    Client for interacting with Cisco IOS devices.
    Uses async wrappers around Netmiko.
    """

    def __init__(
        self,
        host: str,
        port: int = 22,
        username: str = "",
        password: str = "",
    ) -> None:
        self.host = host
        self.port = port
        self.username = username
        self.password = password
        self.device = {
            "device_type": "cisco_ios",
            "host": self.host,
            "port": self.port,
            "username": self.username,
            "password": self.password,
            "global_delay_factor": 2,
        }
        self.net_connect = None

    async def connect(self) -> bool:
        """Establish connection to the Cisco device using Netmiko in a thread pool."""
        logger.debug("cisco.connect", host=self.host)
        if not HAS_NETMIKO:
            logger.error("cisco.connect.failed", reason="Netmiko library not installed")
            return False

        try:

            def _connect() -> Any:
                return ConnectHandler(**self.device)

            self.net_connect = await asyncio.to_thread(_connect)  # type: ignore
            return True
        except (NetmikoTimeoutException, NetmikoAuthenticationException) as e:
            logger.exception("cisco.connect.error", host=self.host, error=str(e))
            return False
        except Exception as e:
            logger.exception("cisco.connect.fatal_error", host=self.host, error=str(e))
            return False

    async def get_system_info(self) -> dict[str, Any]:
        """Retrieve basic system information (Model, OS version)."""
        logger.debug("cisco.get_system_info", host=self.host)
        if not self.net_connect:
            return {"vendor": "Cisco", "model": "Unknown", "os_version": "Unknown"}

        try:

            def _get_info() -> Any:
                return self.net_connect.send_command("show version", use_textfsm=True)

            output = await asyncio.to_thread(_get_info)
            if isinstance(output, list) and len(output) > 0:
                ver = output[0]
                return {
                    "vendor": "Cisco",
                    "model": ver.get("hardware", ["Unknown"])[0],
                    "os_version": ver.get("version", "Unknown"),
                }
            return {"vendor": "Cisco", "model": "Unknown", "os_version": "Unknown"}
        except Exception as e:
            logger.exception("cisco.get_system_info.error", error=str(e))
            return {"vendor": "Cisco", "model": "Unknown", "os_version": "Unknown"}

    async def get_interfaces(self) -> list[dict[str, Any]]:
        """Retrieve a list of network interfaces and their statuses."""
        logger.debug("cisco.get_interfaces", host=self.host)
        if not self.net_connect:
            return []

        try:

            def _get_ints() -> Any:
                return self.net_connect.send_command(
                    "show ip interface brief",
                    use_textfsm=True,
                )

            output = await asyncio.to_thread(_get_ints)
            return output if isinstance(output, list) else []
        except Exception as e:
            logger.exception("cisco.get_interfaces.error", error=str(e))
            return []

    async def apply_radius_config(self, radius_server: str, secret: str) -> bool:
        """Configure RADIUS AAA settings on the device."""
        logger.debug("cisco.apply_radius_config", host=self.host, radius=radius_server)
        if not self.net_connect:
            return False

        commands = [
            "aaa new-model",
            "aaa authentication dot1x default group radius",
            "aaa authorization network default group radius",
            "aaa accounting dot1x default start-stop group radius",
            "radius server CNIAP_AUTH",
            f" address ipv4 {radius_server} auth-port 1812 acct-port 1813",
            f" key {secret}",
            "radius-server dynamic-author",
            f" client {radius_server} server-key {secret}",
            " port 3799",
        ]
        try:

            def _config() -> Any:
                return self.net_connect.send_config_set(commands)

            await asyncio.to_thread(_config)

            def _save() -> Any:
                return self.net_connect.save_config()

            await asyncio.to_thread(_save)

            return True
        except Exception as e:
            logger.exception("cisco.apply_radius_config.error", error=str(e))
            return False

    async def close(self) -> None:
        if self.net_connect:

            def _disconnect() -> Any:
                self.net_connect.disconnect()

            await asyncio.to_thread(_disconnect)
            self.net_connect = None
