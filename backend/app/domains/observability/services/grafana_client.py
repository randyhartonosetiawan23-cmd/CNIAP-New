"""
Grafana API Client - CNIAP
Purpose: Integration with Grafana for dashboard embedding and metrics visualization
Security: API key authentication, audit logging

[ARCHITECTURE]
Grafana runs as separate server - this client provides:
- Dashboard discovery and embedding
- Annotation creation for RADIUS events
- Panel data extraction
"""

from __future__ import annotations

from typing import Any
from urllib.parse import urlencode

import httpx
import structlog

from app.core.config import settings

logger = structlog.get_logger("grafana.client")


class GrafanaClient:
    """
    Grafana HTTP API Client.

    Supports:
    - Dashboard listing and embedding
    - Annotation creation
    - Data source queries
    """

    def __init__(self) -> None:
        self.base_url = getattr(settings, "GRAFANA_URL", "http://grafana:3000")
        self.api_key = getattr(settings, "GRAFANA_API_KEY", "")
        self.org_id = getattr(settings, "GRAFANA_ORG_ID", 1)
        self._client: httpx.AsyncClient | None = None

    @property
    def client(self) -> httpx.AsyncClient:
        if self._client is None or self._client.is_closed:
            headers = {
                "Authorization": f"Bearer {self.api_key}",
                "Content-Type": "application/json",
                "X-Grafana-Org-Id": str(self.org_id),
            }
            self._client = httpx.AsyncClient(
                base_url=self.base_url,
                headers=headers,
                timeout=30.0,
            )
        return self._client

    async def close(self) -> None:
        if self._client:
            await self._client.aclose()
            self._client = None

    # =========================================================================
    # HEALTH & STATUS
    # =========================================================================

    async def health_check(self) -> dict[str, Any]:
        """Check Grafana API connectivity."""
        try:
            response = await self.client.get("/api/health")
            if response.status_code == 200:
                return {
                    "status": "healthy",
                    "version": response.json().get("version", "unknown"),
                    "database": response.json().get("database", "unknown"),
                }
            return {"status": "unhealthy", "error": response.text}
        except Exception as e:
            logger.warning("grafana.health.failed", error=str(e))
            return {"status": "unreachable", "error": str(e)}

    # =========================================================================
    # DASHBOARDS
    # =========================================================================

    async def get_dashboards(self, folder_id: int | None = None) -> list[dict]:
        """Get list of dashboards."""
        try:
            params = {"type": "dash-db"}
            if folder_id:
                params["folderIds"] = folder_id

            response = await self.client.get("/api/search", params=params)
            response.raise_for_status()
            return response.json()
        except Exception as e:
            logger.exception("grafana.dashboards.list_failed", error=str(e))
            return []

    async def get_dashboard_by_uid(self, uid: str) -> dict | None:
        """Get dashboard details by UID."""
        try:
            response = await self.client.get(f"/api/dashboards/uid/{uid}")
            response.raise_for_status()
            return response.json()
        except Exception as e:
            logger.exception("grafana.dashboard.get_failed", uid=uid, error=str(e))
            return None

    def get_embed_url(
        self,
        dashboard_uid: str,
        panel_id: int | None = None,
        from_ts: int | None = None,
        to_ts: int | None = None,
        variables: dict[str, str] | None = None,
        kiosk: bool = True,
    ) -> str:
        """
        Generate embeddable dashboard URL.

        Args:
            dashboard_uid: Dashboard UID
            panel_id: Optional specific panel to embed
            from_ts: Start timestamp (ms)
            to_ts: End timestamp (ms)
            variables: Template variables (var-name=value)
            kiosk: Enable kiosk mode (hide nav)
        """
        params: dict[str, Any] = {"orgId": self.org_id}

        if from_ts:
            params["from"] = from_ts
        if to_ts:
            params["to"] = to_ts
        if kiosk:
            params["kiosk"] = "1"
        if panel_id:
            params["viewPanel"] = panel_id

        # Add template variables
        if variables:
            for key, value in variables.items():
                params[f"var-{key}"] = value

        base = f"{self.base_url}/d/{dashboard_uid}"
        return f"{base}?{urlencode(params)}"

    # =========================================================================
    # ANNOTATIONS
    # =========================================================================

    async def create_annotation(
        self,
        text: str,
        tags: list[str] | None = None,
        dashboard_uid: str | None = None,
        panel_id: int | None = None,
        time_from: int | None = None,
        time_to: int | None = None,
    ) -> dict | None:
        """
        Create annotation on dashboard.

        Useful for marking RADIUS events, policy changes, etc.
        """
        import time

        payload: dict[str, Any] = {
            "text": text,
            "tags": tags or ["cniap"],
            "time": time_from or int(time.time() * 1000),
        }

        if time_to:
            payload["timeEnd"] = time_to
        if dashboard_uid:
            payload["dashboardUID"] = dashboard_uid
        if panel_id:
            payload["panelId"] = panel_id

        try:
            response = await self.client.post("/api/annotations", json=payload)
            response.raise_for_status()
            logger.info("grafana.annotation.created", text=text[:50])
            return response.json()
        except Exception as e:
            logger.exception("grafana.annotation.failed", error=str(e))
            return None

    # =========================================================================
    # DATA SOURCES
    # =========================================================================

    async def get_datasources(self) -> list[dict]:
        """Get configured data sources."""
        try:
            response = await self.client.get("/api/datasources")
            response.raise_for_status()
            return response.json()
        except Exception as e:
            logger.exception("grafana.datasources.list_failed", error=str(e))
            return []

    async def query_datasource(
        self,
        datasource_uid: str,
        query: str,
        from_ts: int,
        to_ts: int,
    ) -> dict | None:
        """
        Execute query against datasource (e.g., Prometheus, TimescaleDB).

        Note: Query format depends on datasource type.
        """
        payload = {
            "queries": [
                {
                    "datasource": {"uid": datasource_uid},
                    "rawSql": query,
                    "format": "table",
                }
            ],
            "from": str(from_ts),
            "to": str(to_ts),
        }

        try:
            response = await self.client.post("/api/ds/query", json=payload)
            response.raise_for_status()
            return response.json()
        except Exception as e:
            logger.exception("grafana.query.failed", error=str(e))
            return None


# Singleton instance
grafana_client = GrafanaClient()


# =============================================================================
# CONVENIENCE FUNCTIONS (from existing grafana_service.py)
# =============================================================================


def get_host_dashboard_url(host_name: str, start_ts: int, end_ts: int) -> str:
    """Generate link to Generic Host Dashboard."""
    return grafana_client.get_embed_url(
        dashboard_uid="host-overview",
        from_ts=start_ts * 1000,
        to_ts=end_ts * 1000,
        variables={"host": host_name},
        kiosk=True,
    )


def get_radius_dashboard_url() -> str:
    """Generate link to RADIUS overview dashboard."""
    return grafana_client.get_embed_url(
        dashboard_uid="radius-overview",
        kiosk=True,
    )


def get_traffic_dashboard_url(interface: str | None = None) -> str:
    """Generate link to Traffic Analysis dashboard."""
    variables = {"interface": interface} if interface else None
    return grafana_client.get_embed_url(
        dashboard_uid="traffic-analysis",
        variables=variables,
        kiosk=True,
    )
