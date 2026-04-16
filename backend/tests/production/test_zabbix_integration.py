#!/usr/bin/env python3
"""
Zabbix Integration Verification
===============================
Validates that Zabbix proxy endpoints are accessible and returning correct data structures.
Mimics frontend calls.

Run: python tests/production/test_zabbix_integration.py
"""

import logging
import os
import sys
from datetime import datetime
from pathlib import Path

import requests

# Configure module logger instead of print()
logger = logging.getLogger(__name__)
logging.basicConfig(level=logging.INFO, format="%(levelname)s: %(message)s")

# Add backend to path
sys.path.insert(0, str(Path(__file__).parent.parent.parent))

# Configuration
BASE_URL = os.getenv("API_BASE_URL", "http://127.0.0.1:8000")
API_V1 = f"{BASE_URL}/api/v1"
ADMIN_EMAIL = os.getenv("ADMIN_EMAIL", "admin@campus.nms")
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "DevAdmin@Cniap2025!")


def get_token():
    try:
        response = requests.post(
            f"{API_V1}/login/access-token",
            data={"username": ADMIN_EMAIL, "password": ADMIN_PASSWORD},
            timeout=30,
        )
        if response.status_code == 200:
            return response.json().get("access_token")
        logger.error("Login failed: %d %s", response.status_code, response.text)
        return None
    except Exception:
        logger.exception("Login error")
        return None


def _check_endpoint(name, url, token):
    headers = {"Authorization": f"Bearer {token}"}
    logger.info("Testing %s (%s)...", name, url)
    try:
        start = datetime.now()
        response = requests.get(f"{API_V1}{url}", headers=headers, timeout=30)
        duration = (datetime.now() - start).total_seconds()

        if response.status_code == 200:
            data = response.json()
            # Basic validation
            if isinstance(data, (dict, list)):
                logger.info("PASS (%s) - %.2fs", name, duration)
                return True, data
            else:
                logger.warning("FAIL (Invalid JSON type) - %s", response.text[:100])
        else:
            logger.warning("FAIL (%d) - %s", response.status_code, response.text[:100])
    except Exception:
        logger.exception("ERROR during test")
    return False, None


def run_tests():
    logger.info("=== Zabbix Integration Verification ===")
    token = get_token()
    if not token:
        logger.critical("Authentication failed. Cannot proceed.")
        sys.exit(1)

    # 1. Health Check
    success, _ = _check_endpoint("Health Check", "/zabbix/health", token)

    # 2. Dashboard Summary (Used in ZabbixPage)
    success, data = _check_endpoint("Dashboard Summary", "/zabbix/dashboard", token)
    if success and data:
        logger.info(
            "   -> Hosts: %s | Problems: %s",
            data.get("hosts", {}).get("total", "?"),
            data.get("problems", {}).get("total", "?"),
        )

    # 3. Problems List (Used in ZabbixPage table)
    success, _ = _check_endpoint("Problems List", "/zabbix/problems?limit=5", token)

    # 4. Hosts List (Used in ZabbixPage stats)
    success, _ = _check_endpoint("Hosts List", "/zabbix/hosts?limit=5", token)

    # 5. Graph Data (Used in host details/modals)
    # Need a host ID first. If hosts list passed, take first one.
    if success:
        # We just assume we can fetch hosts again to get an ID
        response = requests.get(
            f"{API_V1}/zabbix/hosts?limit=1",
            headers={"Authorization": f"Bearer {token}"},
            timeout=30,
        )
        if response.status_code == 200 and len(response.json()) > 0:
            host_id = response.json()[0]["hostid"]
            _check_endpoint(
                f"Host Graphs (ID: {host_id})",
                f"/zabbix/hosts/{host_id}/graphs",
                token,
            )
        else:
            logger.info("   -> Skipping Graph test (No hosts found)")

    logger.info("Verification Complete.")


if __name__ == "__main__":
    run_tests()
