"""
Ubiquiti UniFi Integration Module
---------------------------------
API client for provisioning and managing UniFi Controllers.
"""

import ssl
from typing import Any

import httpx
from structlog import get_logger

logger = get_logger("integrations.unifi")


class UniFiControllerClient:
    """
    Client for interacting with the UniFi SDN Controller.
    Requires Session-based REST API authentication.
    """

    def __init__(
        self,
        host: str,
        port: int = 8443,
        username: str = "",
        password: str = "",
        site: str = "default",
        verify_ssl: bool = False,
    ) -> None:
        self.host = host
        self.port = port
        self.username = username
        self.password = password
        self.site = site
        self.base_url = f"https://{self.host}:{self.port}"

        # Determine SSL verification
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

    async def connect(self) -> bool:
        """Authenticate and establish a cookie session."""
        logger.debug("unifi.connect", host=self.host)

        try:
            response = await self.client.post(
                "/api/login",
                json={"username": self.username, "password": self.password},
            )
            response.raise_for_status()
            # If successful, httpx stores the cookies in self.client.cookies
            return True
        except httpx.HTTPError as e:
            logger.exception("unifi.connect.error", host=self.host, error=str(e))
            return False

    async def get_system_info(self) -> dict[str, Any]:
        """Retrieve controller information."""
        logger.debug("unifi.get_system_info", host=self.host)
        try:
            response = await self.client.get("/api/stat/sysinfo")
            response.raise_for_status()
            data = response.json().get("data", [{}])[0]
            return {
                "vendor": "Ubiquiti",
                "controller_version": data.get("version", "Unknown"),
            }
        except httpx.HTTPError as e:
            logger.exception(
                "unifi.get_system_info.error",
                host=self.host,
                error=str(e),
            )
            return {"vendor": "Ubiquiti", "controller_version": "Unknown"}

    async def apply_radius_profile(
        self,
        profile_name: str,
        radius_server: str,
        secret: str,
    ) -> bool:
        """Create or update a RADIUS profile in the UniFi Site."""
        logger.debug("unifi.apply_radius_profile", host=self.host, profile=profile_name)
        try:
            # First attempt to find existing profile
            resp = await self.client.get(f"/api/s/{self.site}/rest/radiusprofile")
            resp.raise_for_status()
            profiles = resp.json().get("data", [])
            existing = next(
                (p for p in profiles if p.get("name") == profile_name),
                None,
            )

            payload = {
                "name": profile_name,
                "auth_servers": [
                    {"ip": radius_server, "port": 1812, "xsecret": secret},
                ],
                "acct_servers": [
                    {"ip": radius_server, "port": 1813, "xsecret": secret},
                ],
                "vlan_enabled": True,
            }

            if existing:
                # Update
                profile_id = existing["_id"]
                await self.client.put(
                    f"/api/s/{self.site}/rest/radiusprofile/{profile_id}",
                    json=payload,
                )
            else:
                # Create
                await self.client.post(
                    f"/api/s/{self.site}/rest/radiusprofile",
                    json=payload,
                )
            return True
        except httpx.HTTPError as e:
            logger.exception("unifi.apply_radius_profile.error", error=str(e))
            return False

    async def close(self) -> None:
        """Close the Async client session"""
        await self.client.post("/api/logout")
        await self.client.aclose()
