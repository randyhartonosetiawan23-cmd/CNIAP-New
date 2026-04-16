#!/usr/bin/env python3
"""
FreeRADIUS Validation Tests - CNIAP Enterprise
========================================
Validates RADIUS authentication and accounting by executing `radtest`
inside the FreeRADIUS container against the backend.

Run: python tests/production/radius_tests.py
"""

import os
import subprocess
import sys
import time
from datetime import datetime
from pathlib import Path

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

RADIUS_CONTAINER = "campus_nms_radius_dev"
RADIUS_SECRET = "testing123"
TEST_USER = "radius_test_user_v1"
TEST_PASS = "TestPass123!"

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
    token = get_token()
    return {"Authorization": f"Bearer {token}"} if token else {}


def create_test_user():
    """Create a temporary RADIUS user."""
    # First check if exists via search/list or just try delete first
    delete_test_user(silent=True)

    payload = {
        "username": TEST_USER,
        "password": TEST_PASS,
        # "description": "Automated Test User",
        # Add minimal required fields if any
    }

    try:
        resp = requests.post(
            f"{API_V1}/radius/users",
            json=payload,
            headers=headers(),
            timeout=60,
        )
        if resp.status_code in [200, 201]:
            return True
        else:
            return False
    except Exception:
        return False


def delete_test_user(silent=False):
    """Delete the test user if exists."""
    if not silent:
        pass
    try:
        # Try search first
        resp = requests.get(
            f"{API_V1}/radius/users?search={TEST_USER}",
            headers=headers(),
            timeout=60,
        )
        items = []
        if resp.status_code == 200:
            data = resp.json()
            if isinstance(data, list):
                items = data
            elif isinstance(data, dict) and "items" in data:
                items = data["items"]

        target = next((u for u in items if u["username"] == TEST_USER), None)

        # Fallback to full list if search didn't return strict match or if search not supported
        if not target:
            resp = requests.get(f"{API_V1}/radius/users", headers=headers(), timeout=60)
            if resp.status_code == 200:
                data = resp.json()
                if isinstance(data, list):
                    items = data
                elif isinstance(data, dict) and "items" in data:
                    items = data["items"]
                target = next((u for u in items if u["username"] == TEST_USER), None)

        if target:
            if not silent:
                pass
            del_resp = requests.delete(
                f"{API_V1}/radius/users/{target['id']}",
                headers=headers(),
                timeout=60,
            )
            if del_resp.status_code in [200, 204]:
                if not silent:
                    pass
            else:
                if not silent:
                    pass
        else:
            if not silent:
                pass

    except Exception:
        if not silent:
            pass


def run_radtest(username, password, secret, expect_accept=True):
    """Run radtest inside Docker container."""
    cmd = [
        "docker",
        "exec",
        RADIUS_CONTAINER,
        "radtest",
        username,
        password,
        "localhost",
        "0",
        secret,
    ]

    try:
        result = subprocess.run(  # noqa: S603
            cmd,
            check=False,
            capture_output=True,
            text=True,
            timeout=60,
        )
        output = result.stdout + result.stderr

        if expect_accept:
            if "Access-Accept" in output:
                return True, output
            return False, output
        else:
            if "Access-Reject" in output:
                return True, output
            return False, output
    except Exception as e:
        return False, str(e)


def test_full_flow():
    if not get_token():
        add_result("Init", "FAIL", "Could not get API token")
        return False

    # 1. Create User
    if not create_test_user():
        add_result("Setup", "FAIL", "Could not create test user")
        return False

    # Allow slight propagation delay if needed (though DB writes are usually immediate)
    time.sleep(1)

    # 2. Test Valid Auth
    success, output = run_radtest(
        TEST_USER,
        TEST_PASS,
        RADIUS_SECRET,
        expect_accept=True,
    )
    if success:
        add_result("C1.1 Valid Authentication", "PASS")
    else:
        add_result(
            "C1.1 Valid Authentication",
            "FAIL",
            f"Did not receive Access-Accept. Output: {output[:200]}...",
        )

    # 3. Test Invalid Password
    success, output = run_radtest(
        TEST_USER,
        "wrongpass",
        RADIUS_SECRET,
        expect_accept=False,
    )
    if success:
        add_result("C1.2 Invalid Password", "PASS", "Correctly rejected")
    else:
        add_result(
            "C1.2 Invalid Password",
            "FAIL",
            f"Did not receive Access-Reject. Output: {output[:200]}...",
        )

    # 4. Test Unknown User
    success, output = run_radtest(
        "unknown_ghost_user",
        "anypass",
        RADIUS_SECRET,
        expect_accept=False,
    )
    if success:
        add_result("C1.3 Unknown User", "PASS", "Correctly rejected")
    else:
        add_result(
            "C1.3 Unknown User",
            "FAIL",
            "Did not confirm matching reject behavior",
        )

    # Cleanup
    delete_test_user()

    # Summary
    passed = sum(1 for r in results if r["status"] == "PASS")
    total = len(results)

    return passed == total


if __name__ == "__main__":
    success = test_full_flow()
    sys.exit(0 if success else 1)
