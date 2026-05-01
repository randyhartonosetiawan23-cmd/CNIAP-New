# [2026-04-30] AI-ASSISTANT
# CHANGE  : New Keycloak Identity Synchronization Service
# REASON  : Supporting centralized IdP for Enterprise admins and RBAC enforcement
# IMPACT  : Identity layer, Keycloak integration
# REF     : CNIAP-ARCH-KEYCLOAK-2026

from __future__ import annotations

import httpx
import structlog
from typing import Any, Optional
from pydantic import SecretStr

from app.core.config import settings
from app.domains.identity.models.user_model import AdminUser

logger = structlog.get_logger(__name__)

class KeycloakService:
    """Enterprise Identity Synchronization Service for Keycloak.
    Handles user mirroring, session management, and RBAC mapping.
    """

    def __init__(self) -> None:
        self.base_url = settings.KEYCLOAK_URL
        self.realm = settings.KEYCLOAK_REALM
        self.client_id = settings.KEYCLOAK_CLIENT_ID
        self.client_secret = settings.KEYCLOAK_CLIENT_SECRET
        self._admin_token: Optional[str] = None

    async def _get_admin_token(self) -> str:
        """Obtain admin access token via password flow for master realm."""
        if self._admin_token:
            return self._admin_token

        async with httpx.AsyncClient() as client:
            # Note: We use the master realm and admin-cli for administrative tasks
            resp = await client.post(
                f"{self.base_url}/realms/master/protocol/openid-connect/token",
                data={
                    "grant_type": "password",
                    "client_id": "admin-cli",
                    "username": settings.KEYCLOAK_ADMIN_USERNAME,
                    "password": settings.KEYCLOAK_ADMIN_PASSWORD.get_secret_value() if settings.KEYCLOAK_ADMIN_PASSWORD else "",
                },
                timeout=10.0,
            )
            resp.raise_for_status()
            data = resp.json()
            self._admin_token = data["access_token"]
            return self._admin_token

    async def sync_user(self, user: AdminUser) -> bool:
        """Sync a local AdminUser to Keycloak."""
        logger.info("Syncing user to Keycloak", username=user.username, realm=self.realm)
        
        token = await self._get_admin_token()
        headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}

        user_data = {
            "username": user.username,
            "email": user.email,
            "enabled": user.is_active,
            "firstName": user.full_name.split()[0] if user.full_name else "",
            "lastName": " ".join(user.full_name.split()[1:]) if user.full_name and len(user.full_name.split()) > 1 else "",
            "attributes": {
                "cniap_user_id": [str(user.id)],
                "noc_role": ["admin" if user.is_superuser else "viewer"]
            }
        }

        async with httpx.AsyncClient() as client:
            # 1. Check if user exists
            resp = await client.get(
                f"{self.base_url}/admin/realms/{self.realm}/users",
                params={"username": user.username},
                headers=headers,
            )
            resp.raise_for_status()
            users = resp.json()

            if users:
                # Update existing user
                kc_user_id = users[0]["id"]
                resp = await client.put(
                    f"{self.base_url}/admin/realms/{self.realm}/users/{kc_user_id}",
                    json=user_data,
                    headers=headers,
                )
            else:
                # Create new user
                resp = await client.post(
                    f"{self.base_url}/admin/realms/{self.realm}/users",
                    json=user_data,
                    headers=headers,
                )
            
            if resp.status_code not in (201, 204):
                logger.error("Failed to sync user to Keycloak", status=resp.status_code, body=resp.text)
                return False

            return True

    async def delete_user(self, username: str) -> bool:
        """Remove user from Keycloak."""
        token = await self._get_admin_token()
        headers = {"Authorization": f"Bearer {token}"}

        async with httpx.AsyncClient() as client:
            resp = await client.get(
                f"{self.base_url}/admin/realms/{self.realm}/users",
                params={"username": username},
                headers=headers,
            )
            resp.raise_for_status()
            users = resp.json()

            if not users:
                return True

            kc_user_id = users[0]["id"]
            resp = await client.delete(
                f"{self.base_url}/admin/realms/{self.realm}/users/{kc_user_id}",
                headers=headers,
            )
            return resp.status_code == 204

keycloak_service = KeycloakService()
