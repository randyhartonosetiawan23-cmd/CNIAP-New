"""
Ruijie Integration Module
-------------------------
API client for provisioning and managing Ruijie / Reyee network devices.
"""

import ssl
from typing import Any

import httpx
from structlog import get_logger

logger = get_logger("integrations.ruijie")


class RuijieClient:
    """
    Client for interacting with Ruijie devices via Cloud API or local Web CLI REST interface.
    """

    def __init__(
        self,
        host: str,
        port: int = 443,
        username: str = "",
        password: str = "",
        verify_ssl: bool = False,
    ) -> None:
        self.host = host
        self.port = port
        self.username = username
        self.password = password
        self.base_url = f"https://{self.host}:{self.port}"

        verify = verify_ssl
        if not verify_ssl:
            verify = httpx.create_ssl_context()
            verify.check_hostname = False
            verify.verify_mode = ssl.CERT_NONE

        self.client = httpx.AsyncClient(
            base_url=self.base_url,
            verify=verify,
            timeout=10.0,
        )
        self.token = ""

    async def connect(self) -> bool:
        """Authenticate with the Ruijie device/controller via HTTP."""
        logger.debug("ruijie.connect", host=self.host)
        try:
            # Example Ruijie standard login endpoint
            response = await self.client.post(
                "/api/auth/login",
                json={"username": self.username, "password": self.password},
            )
            response.raise_for_status()
            data = response.json()
            if data.get("code") == 0:
                self.token = data.get("data", {}).get("token", "")
                self.client.headers.update({"Authorization": f"Bearer {self.token}"})
                return True
            return False
        except httpx.HTTPError as e:
            logger.exception("ruijie.connect.error", host=self.host, error=str(e))
            return False

    async def get_system_info(self) -> dict[str, Any]:
        """Retrieve system information."""
        logger.debug("ruijie.get_system_info", host=self.host)
        try:
            response = await self.client.get("/api/system/info")
            response.raise_for_status()
            data = response.json().get("data", {})
            return {
                "vendor": "Ruijie",
                "model": data.get("model", "Unknown Model"),
                "version": data.get("version", "Unknown"),
            }
        except httpx.HTTPError as e:
            logger.exception(
                "ruijie.get_system_info.error",
                host=self.host,
                error=str(e),
            )
            return {"vendor": "Ruijie", "model": "Unknown"}

    async def apply_radius_config(self, radius_server: str, secret: str) -> bool:
        """Configure AAA and 802.1X/Portal RADIUS settings."""
        logger.debug("ruijie.apply_radius_config", host=self.host, radius=radius_server)
        try:
            payload = {
                "radius_ip": radius_server,
                "auth_port": 1812,
                "acct_port": 1813,
                "secret": secret,
                "coa_enabled": True,
            }
            res = await self.client.put("/api/system/aaa/radius", json=payload)
            res.raise_for_status()
            return res.json().get("code") == 0
        except httpx.HTTPError as e:
            logger.exception(
                "ruijie.apply_radius_config.error",
                host=self.host,
                error=str(e),
            )
            return False

    async def close(self) -> None:
        """Close connection"""
        await self.client.aclose()
