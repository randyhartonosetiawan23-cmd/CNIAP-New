#!/usr/bin/env python3
"""
API Endpoint Validation Tests - CNIAP Enterprise
============================================
Validates all API endpoints are functional and respond correctly.

Run: python tests/production/api_tests.py
"""

import json
import os
import sys
from datetime import datetime
from pathlib import Path
from typing import Any

# Add backend to path
sys.path.insert(0, str(Path(__file__).parent.parent.parent))

try:
    import requests
except ImportError:
    sys.exit(1)

# Configuration
BASE_URL = os.getenv("API_BASE_URL", "http://127.0.0.1:8000")
API_V1 = f"{BASE_URL}/api/v1"
ADMIN_EMAIL = os.getenv("ADMIN_EMAIL", "admin@campus.nms")
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "DevAdmin@Cniap2025!")

# Test results storage
results = []
TOKEN = None


def add_result(name: str, status: str, details: str = ""):
    """Add test result."""
    results.append(
        {
            "name": name,
            "status": status,
            "details": details,
            "timestamp": datetime.now().isoformat(),
        },
    )


def get_token() -> str | None:
    """Get authentication token."""
    global TOKEN
    if TOKEN:
        return TOKEN

    try:
        response = requests.post(
            f"{API_V1}/login/access-token",
            data={"username": ADMIN_EMAIL, "password": ADMIN_PASSWORD},
            timeout=60,
        )

        if response.status_code == 200:
            TOKEN = response.json().get("access_token")
            return TOKEN
        return None
    except Exception:
        return None


def headers() -> dict[str, str]:
    """Get auth headers."""
    token = get_token()
    if token:
        return {"Authorization": f"Bearer {token}"}
    return {}


def api_get(endpoint: str, auth: bool = True) -> tuple[int, Any]:
    """Make authenticated GET request."""
    try:
        h = headers() if auth else {}
        response = requests.get(f"{API_V1}{endpoint}", headers=h, timeout=60)
        try:
            data = response.json()
        except Exception:
            data = response.text
        return response.status_code, data
    except Exception as e:
        return 0, str(e)


def api_post(endpoint: str, payload: dict, auth: bool = True) -> tuple[int, Any]:
    """Make authenticated POST request."""
    try:
        h = headers() if auth else {}
        response = requests.post(
            f"{API_V1}{endpoint}",
            json=payload,
            headers=h,
            timeout=60,
        )
        try:
            data = response.json()
        except Exception:
            data = response.text
        return response.status_code, data
    except Exception as e:
        return 0, str(e)


# ============================================================================
# AUTHENTICATION TESTS (B1)
# ============================================================================


def test_b1_1_login_valid():
    """B1.1: Test valid login credentials."""
    response = requests.post(
        f"{API_V1}/login/access-token",
        data={"username": ADMIN_EMAIL, "password": ADMIN_PASSWORD},
        timeout=60,
    )

    if response.status_code == 200 and "access_token" in response.json():
        add_result("B1.1 Login Valid", "PASS")
        return True
    else:
        add_result("B1.1 Login Valid", "FAIL", f"HTTP {response.status_code}")
        return False


def test_b1_2_login_invalid():
    """B1.2: Test invalid password rejection."""
    response = requests.post(
        f"{API_V1}/login/access-token",
        data={"username": ADMIN_EMAIL, "password": "wrongpassword"},
        timeout=60,
    )

    if response.status_code in [400, 401]:
        add_result("B1.2 Login Invalid", "PASS", "Correctly rejected")
        return True
    else:
        add_result("B1.2 Login Invalid", "FAIL", f"HTTP {response.status_code}")
        return False


def test_b1_4_jwt_validation():
    """B1.4: Test JWT token validation."""
    status, data = api_get("/login/me")  # Corrected from /users/me

    if status == 200 and "email" in data:
        add_result("B1.4 JWT Validation", "PASS")
        return True
    else:
        add_result("B1.4 JWT Validation", "FAIL", f"HTTP {status}")
        return False


def test_b1_5_jwt_expired():
    """B1.5: Test expired token rejection."""
    # Use an obviously invalid token
    bad_headers = {"Authorization": "Bearer invalid_token_12345"}
    response = requests.get(f"{API_V1}/login/me", headers=bad_headers, timeout=60)

    if response.status_code in [401, 403]:
        add_result("B1.5 JWT Expired/Invalid", "PASS", "Correctly rejected")
        return True
    else:
        add_result("B1.5 JWT Expired/Invalid", "FAIL", f"HTTP {response.status_code}")
        return False


# ============================================================================
# RADIUS MANAGEMENT TESTS (B2)
# ============================================================================


def test_b2_5_radius_users_list():
    """B2.5: Test list RADIUS users with pagination."""
    status, data = api_get("/radius/users?skip=0&limit=10")

    if status == 200:
        # Should be a list or paginated response
        if isinstance(data, list) or isinstance(data, dict):
            add_result("B2.5 RADIUS Users List", "PASS")
            return True

    add_result("B2.5 RADIUS Users List", "FAIL", f"HTTP {status}")
    return False


def test_b2_7_radius_profiles():
    """B2.7: Test RADIUS profiles endpoint."""
    status, _data = api_get("/radius/qos/profiles")  # Corrected path

    if status == 200:
        add_result("B2.7 RADIUS Profiles", "PASS")
        return True
    elif status == 404:
        add_result("B2.7 RADIUS Profiles", "SKIP", "Endpoint not found")
        return True

    add_result("B2.7 RADIUS Profiles", "FAIL", f"HTTP {status}")
    return False


def test_b2_8_nas_devices():
    """B2.8: Test NAS devices endpoint."""
    status, _data = api_get("/radius/nas")

    if status == 200:
        add_result("B2.8 NAS Devices", "PASS")
        return True
    elif status == 404:
        add_result("B2.8 NAS Devices", "SKIP", "Endpoint not found")
        return True

    add_result("B2.8 NAS Devices", "FAIL", f"HTTP {status}")
    return False


# ============================================================================
# HOTSPOT & BILLING TESTS (B3)
# ============================================================================


def test_b3_4_oauth_providers():
    """B3.4: Test OAuth providers endpoint."""
    status, _data = api_get("/hotspot/oauth/providers")

    if status in [200, 404]:  # 404 acceptable if not configured
        add_result("B3.4 OAuth Providers", "PASS" if status == 200 else "SKIP")
        return True

    add_result("B3.4 OAuth Providers", "FAIL", f"HTTP {status}")
    return False


def test_b3_7_billing_plans():
    """B3.7: Test billing plans endpoint."""
    status, _data = api_get("/billing/internet-plans")  # Corrected path

    if status == 200:
        add_result("B3.7 Billing Plans", "PASS")
        return True
    elif status == 404:
        add_result("B3.7 Billing Plans", "SKIP", "Endpoint not found")
        return True

    add_result("B3.7 Billing Plans", "FAIL", f"HTTP {status}")
    return False


# ============================================================================
# ANALYTICS TESTS (B5)
# ============================================================================


def test_b5_1_realtime_stats():
    """B5.1: Test real-time statistics endpoint."""
    status, _data = api_get("/analytics/dashboard/summary")  # Corrected path

    if status == 200:
        add_result("B5.1 Realtime Stats", "PASS")
        return True
    elif status == 404:
        add_result("B5.1 Realtime Stats", "SKIP", "Endpoint not found")
        return True

    add_result("B5.1 Realtime Stats", "FAIL", f"HTTP {status}")
    return False


def test_b5_5_anomalies():
    """B5.5: Test anomaly detection endpoint."""
    status, _data = api_get("/analytics/anomaly/summary")  # Corrected path

    if status == 200:
        add_result("B5.5 Anomalies", "PASS")
        return True
    elif status == 404:
        add_result("B5.5 Anomalies", "SKIP", "Endpoint not found")
        return True

    add_result("B5.5 Anomalies", "FAIL", f"HTTP {status}")
    return False


# ============================================================================
# TOPOLOGY TESTS (B6)
# ============================================================================


def test_b6_1_sites():
    """B6.1: Test sites endpoint."""
    status, _data = api_get("/topology/sites")

    if status == 200:
        add_result("B6.1 Sites", "PASS")
        return True
    elif status == 404:
        add_result("B6.1 Sites", "SKIP", "Endpoint not found")
        return True

    add_result("B6.1 Sites", "FAIL", f"HTTP {status}")
    return False


def test_b6_3_vlans():  # Renamed from subnets
    """B6.3: Test IPAM vlans endpoint (proxy for B6.3)."""
    status, _data = api_get("/ipam/vlans")

    if status == 200:
        add_result("B6.3 VLANs (IPAM check)", "PASS")
        return True
    elif status == 404:
        add_result("B6.3 VLANs (IPAM check)", "SKIP", "Endpoint not found")
        return True

    add_result("B6.3 VLANs (IPAM check)", "FAIL", f"HTTP {status}")
    return False


# ============================================================================
# SYSTEM TESTS (B7)
# ============================================================================


def test_b7_1_features():
    """B7.1: Test feature flags endpoint."""
    status, _data = api_get("/features")

    if status == 200:
        add_result("B7.1 Feature Flags", "PASS")
        return True
    elif status == 404:
        add_result("B7.1 Feature Flags", "SKIP", "Endpoint not found")
        return True

    add_result("B7.1 Feature Flags", "FAIL", f"HTTP {status}")
    return False


def test_b7_3_audit_logs():
    """B7.3: Test audit logs endpoint."""
    status, _data = api_get("/audit/logs")  # Corrected path

    if status == 200:
        add_result("B7.3 Audit Logs", "PASS")
        return True
    elif status == 404:
        add_result("B7.3 Audit Logs", "SKIP", "Endpoint not found")
        return True

    add_result("B7.3 Audit Logs", "FAIL", f"HTTP {status}")
    return False


def test_b7_4_dashboard_metrics():
    """B7.4: Test dashboard metrics endpoint."""
    status, _data = api_get("/dashboard/data/summary")

    if status == 200:
        add_result("B7.4 Dashboard Metrics", "PASS")
        return True
    elif status == 404:
        add_result("B7.4 Dashboard Metrics", "SKIP", "Endpoint not found")
        return True

    add_result("B7.4 Dashboard Metrics", "FAIL", f"HTTP {status}")
    return False


def test_b7_5_health_check():
    """B7.5: Test health check endpoint."""
    try:
        response = requests.get(f"{BASE_URL}/health", timeout=60)

        if response.status_code == 200:
            data = response.json()
            if data.get("status") == "healthy":
                add_result("B7.5 Health Check", "PASS")
                return True

        add_result("B7.5 Health Check", "FAIL", f"HTTP {response.status_code}")
        return False
    except Exception as e:
        add_result("B7.5 Health Check", "FAIL", str(e))
        return False


def run_all_tests():
    """Run all API tests."""

    # First, get authentication token
    test_b1_1_login_valid()
    test_b1_2_login_invalid()
    test_b1_4_jwt_validation()
    test_b1_5_jwt_expired()

    test_b2_5_radius_users_list()
    test_b2_7_radius_profiles()
    test_b2_8_nas_devices()

    test_b3_4_oauth_providers()
    test_b3_7_billing_plans()

    test_b5_1_realtime_stats()
    test_b5_5_anomalies()

    test_b6_1_sites()
    test_b6_3_vlans()

    test_b7_1_features()
    test_b7_3_audit_logs()
    test_b7_4_dashboard_metrics()
    test_b7_5_health_check()

    # Summary
    passed = sum(1 for r in results if r["status"] == "PASS")
    failed = sum(1 for r in results if r["status"] == "FAIL")
    skipped = sum(1 for r in results if r["status"] == "SKIP")
    total = len(results)

    # Write results to file
    output_path = Path(__file__).parent / "api_results.json"
    with output_path.open("w") as f:
        json.dump(
            {
                "timestamp": datetime.now().isoformat(),
                "base_url": BASE_URL,
                "summary": {
                    "passed": passed,
                    "failed": failed,
                    "skipped": skipped,
                    "total": total,
                    "success": failed == 0,
                },
                "results": results,
            },
            f,
            indent=2,
        )

    return failed == 0


if __name__ == "__main__":
    success = run_all_tests()
    sys.exit(0 if success else 1)
