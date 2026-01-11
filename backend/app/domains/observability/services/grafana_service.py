"""
Grafana Deep Link Generator
Purpose: Generate context-aware links for forensic analysis.
"""

from urllib.parse import urlencode

GRAFANA_BASE_URL = "http://grafana.campus.local"


def get_host_dashboard_url(host_name: str, start_ts: int, end_ts: int) -> str:
    """Generate link to Generic Host Dashboard."""
    params = {
        "orgId": 1,
        "var-host": host_name,
        "from": start_ts * 1000,
        "to": end_ts * 1000,
        "viewPanel": 2,  # Traffic Panel ID
    }
    return f"{GRAFANA_BASE_URL}/d/host-overview?{urlencode(params)}"


def get_radius_dashboard_url() -> str:
    return f"{GRAFANA_BASE_URL}/d/radius-overview?orgId=1&refresh=30s"
