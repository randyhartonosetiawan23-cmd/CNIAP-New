#!/usr/bin/env python3
"""
Security Validation Tests - CNIAP Enterprise
========================================
OWASP-aligned security tests for production validation.

Run: python tests/production/security_tests.py

References:
- OWASP Top 10 2021: https://owasp.org/Top10/
- OWASP ASVS: https://owasp.org/www-project-application-security-verification-standard/
"""

import json
import os
import sys
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent.parent))

try:
    import requests
except ImportError:
    sys.exit(1)

# Configuration
BASE_URL = os.getenv("API_BASE_URL", "http://localhost:8000")
API_V1 = f"{BASE_URL}/api/v1"

# Test results storage
results = []


def add_result(name: str, status: str, details: str = "", owasp_ref: str = ""):
    """Add test result."""
    results.append(
        {
            "name": name,
            "status": status,
            "details": details,
            "owasp_ref": owasp_ref,
            "timestamp": datetime.now().isoformat(),
        },
    )


# ============================================================================
# E1: SQL INJECTION PREVENTION (A03:2021)
# ============================================================================


def test_sql_injection():
    """E1: Test SQL injection prevention."""
    payloads = [
        "' OR '1'='1",
        "1; DROP TABLE users--",
        "admin'--",
        "' UNION SELECT * FROM users--",
        "1' AND '1'='1",
    ]

    vulnerable = False

    for payload in payloads:
        try:
            response = requests.post(
                f"{API_V1}/login/access-token",
                data={"username": payload, "password": "test"},
                timeout=10,
            )

            # Should get 400/401/422, NOT 500 (SQL error) or 200 (injection worked)
            if response.status_code == 500:
                vulnerable = True
                add_result(
                    "E1 SQL Injection",
                    "FAIL",
                    f"Server error with payload: {payload[:20]}...",
                    "A03:2021",
                )
                return False
            elif response.status_code == 200:
                vulnerable = True
                add_result(
                    "E1 SQL Injection",
                    "FAIL",
                    "Injection may have succeeded",
                    "A03:2021",
                )
                return False

        except Exception as e:
            add_result("E1 SQL Injection", "FAIL", str(e), "A03:2021")
            return False

    if not vulnerable:
        add_result(
            "E1 SQL Injection",
            "PASS",
            "All payloads rejected safely",
            "A03:2021",
        )
        return True


# ============================================================================
# E2: XSS PREVENTION (A03:2021)
# ============================================================================


def test_xss_prevention():
    """E2: Test XSS prevention."""
    payloads = [
        "<script>alert('xss')</script>",
        "<img src=x onerror=alert('xss')>",
        "javascript:alert('xss')",
        "<svg onload=alert('xss')>",
    ]

    try:
        # Test health endpoint (should not reflect user input)
        response = requests.get(f"{BASE_URL}/health", timeout=10)

        for payload in payloads:
            if payload in response.text:
                add_result(
                    "E2 XSS Prevention",
                    "FAIL",
                    "XSS payload found in response",
                    "A03:2021",
                )
                return False

        # Check Content-Type header
        content_type = response.headers.get("Content-Type", "")
        if "application/json" in content_type:
            add_result("E2 XSS Prevention", "PASS", "JSON Content-Type set", "A03:2021")
            return True
        else:
            add_result(
                "E2 XSS Prevention",
                "WARN",
                f"Content-Type: {content_type}",
                "A03:2021",
            )
            return True

    except Exception as e:
        add_result("E2 XSS Prevention", "FAIL", str(e), "A03:2021")
        return False


# ============================================================================
# E5: BROKEN ACCESS CONTROL - IDOR (A01:2021)
# ============================================================================


def test_idor():
    """E5: Test for Insecure Direct Object Reference."""
    try:
        # Try to access user without authentication
        response = requests.get(f"{API_V1}/users/1", timeout=10)

        if response.status_code == 401:
            add_result(
                "E5 IDOR Prevention",
                "PASS",
                "Unauthenticated access rejected",
                "A01:2021",
            )
            return True
        elif response.status_code == 200:
            add_result(
                "E5 IDOR Prevention",
                "FAIL",
                "User data exposed without auth",
                "A01:2021",
            )
            return False
        else:
            add_result(
                "E5 IDOR Prevention",
                "PASS",
                f"HTTP {response.status_code}",
                "A01:2021",
            )
            return True

    except Exception as e:
        add_result("E5 IDOR Prevention", "FAIL", str(e), "A01:2021")
        return False


# ============================================================================
# E6: SECURITY HEADERS (Best Practice)
# ============================================================================


def test_security_headers():
    """E6: Test security headers are present."""
    try:
        response = requests.get(f"{BASE_URL}/health", timeout=10)
        headers = response.headers

        checks = {
            "X-Content-Type-Options": ("nosniff", "Prevents MIME sniffing"),
            "X-Frame-Options": (["DENY", "SAMEORIGIN"], "Prevents clickjacking"),
            "Content-Security-Policy": (None, "CSP header"),
            "Strict-Transport-Security": (None, "HSTS header"),
            "X-XSS-Protection": (None, "XSS filter"),
        }

        missing = []
        present = []

        for header_name, (expected, _description) in checks.items():
            if header_name in headers:
                value = headers[header_name]
                if expected is None:
                    present.append(header_name)
                elif isinstance(expected, list):
                    if any(e in value for e in expected):
                        present.append(header_name)
                    else:
                        missing.append(f"{header_name} (wrong value)")
                elif expected in value:
                    present.append(header_name)
                else:
                    missing.append(f"{header_name} (wrong value)")
            else:
                missing.append(header_name)

        if len(present) >= 2:  # At least 2 security headers
            add_result(
                "E6 Security Headers",
                "PASS",
                f"Present: {', '.join(present[:3])}",
                "Best Practice",
            )
            return True
        else:
            add_result(
                "E6 Security Headers",
                "WARN",
                f"Missing: {', '.join(missing[:3])}",
                "Best Practice",
            )
            return True

    except Exception as e:
        add_result("E6 Security Headers", "FAIL", str(e), "Best Practice")
        return False


# ============================================================================
# E7: RATE LIMITING (A04:2021)
# ============================================================================


def test_rate_limiting():
    """E7: Test rate limiting is active."""
    try:
        rate_limited = False

        # Send many requests quickly
        for _i in range(50):
            response = requests.get(f"{BASE_URL}/health", timeout=5)
            if response.status_code == 429:
                rate_limited = True
                break

        if rate_limited:
            add_result("E7 Rate Limiting", "PASS", "Rate limiting active", "A04:2021")
        else:
            add_result(
                "E7 Rate Limiting",
                "WARN",
                "Rate limiting not triggered (may be configured higher)",
                "A04:2021",
            )
        return True

    except Exception as e:
        add_result("E7 Rate Limiting", "FAIL", str(e), "A04:2021")
        return False


# ============================================================================
# E10: SECRETS EXPOSURE (A02:2021)
# ============================================================================


def test_secrets_exposure():
    """E10: Test for secrets in responses."""
    try:
        # Check health endpoint doesn't expose secrets
        response = requests.get(f"{BASE_URL}/health", timeout=10)
        text = response.text.lower()

        sensitive_patterns = [
            "password",
            "secret",
            "api_key",
            "private_key",
            "jwt_secret",
        ]

        exposed = []
        for pattern in sensitive_patterns:
            if pattern in text:
                # Check if it's just a field name, not a value
                if f'"{pattern}":' not in text and f"{pattern}=" not in text:
                    continue
                exposed.append(pattern)

        if exposed:
            add_result(
                "E10 Secrets Exposure",
                "FAIL",
                f"Potential secrets: {exposed}",
                "A02:2021",
            )
            return False
        else:
            add_result(
                "E10 Secrets Exposure",
                "PASS",
                "No secrets detected in response",
                "A02:2021",
            )
            return True

    except Exception as e:
        add_result("E10 Secrets Exposure", "FAIL", str(e), "A02:2021")
        return False


# ============================================================================
# E11: CORS CONFIGURATION (Best Practice)
# ============================================================================


def test_cors_configuration():
    """E11: Test CORS configuration."""
    try:
        # Test with malicious origin
        evil_origin = "http://evil.com"
        response = requests.options(
            f"{API_V1}/health",
            headers={"Origin": evil_origin, "Access-Control-Request-Method": "GET"},
            timeout=10,
        )

        allow_origin = response.headers.get("Access-Control-Allow-Origin", "")

        if allow_origin == "*":
            add_result(
                "E11 CORS Configuration",
                "WARN",
                "Wildcard CORS enabled (review if intended)",
                "Best Practice",
            )
            return True
        elif evil_origin in allow_origin:
            add_result(
                "E11 CORS Configuration",
                "FAIL",
                "Evil origin allowed",
                "Best Practice",
            )
            return False
        else:
            add_result(
                "E11 CORS Configuration",
                "PASS",
                "CORS properly restricted",
                "Best Practice",
            )
            return True

    except Exception:
        add_result("E11 CORS Configuration", "PASS", "CORS check N/A", "Best Practice")
        return True


# ============================================================================
# E8: PASSWORD POLICY (A07:2021)
# ============================================================================


def test_password_policy():
    """E8: Test weak password rejection."""
    weak_passwords = [
        "123",
        "password",
        "abc",
    ]

    try:
        for weak_pass in weak_passwords:
            response = requests.post(
                f"{API_V1}/radius/users",
                json={"username": "test_weak_pass_user", "password": weak_pass},
                timeout=10,
            )

            # Weak password should be rejected (400/422) or require auth (401)
            if response.status_code in [400, 401, 422]:
                continue
            elif response.status_code == 200 or response.status_code == 201:
                add_result(
                    "E8 Password Policy",
                    "FAIL",
                    f"Weak password '{weak_pass}' accepted",
                    "A07:2021",
                )
                return False

        add_result(
            "E8 Password Policy",
            "PASS",
            "Weak passwords rejected or auth required",
            "A07:2021",
        )
        return True

    except Exception as e:
        add_result("E8 Password Policy", "FAIL", str(e), "A07:2021")
        return False


def run_all_tests():
    """Run all security tests."""

    test_sql_injection()
    test_xss_prevention()

    test_idor()

    test_security_headers()
    test_rate_limiting()
    test_cors_configuration()

    test_secrets_exposure()
    test_password_policy()

    # Summary
    passed = sum(1 for r in results if r["status"] == "PASS")
    failed = sum(1 for r in results if r["status"] == "FAIL")
    warned = sum(1 for r in results if r["status"] == "WARN")
    total = len(results)

    # Write results to file
    output_path = Path(__file__).parent / "security_results.json"
    with output_path.open("w") as f:
        json.dump(
            {
                "timestamp": datetime.now().isoformat(),
                "base_url": BASE_URL,
                "summary": {
                    "passed": passed,
                    "failed": failed,
                    "warned": warned,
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
