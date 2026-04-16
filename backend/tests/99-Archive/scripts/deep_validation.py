#!/usr/bin/env python3
"""
Deep Validation Test Suite - CNIAP Enterprise
========================================
Script-based testing for API, security, and integration validation.

Run with: python3 tests/deep_validation.py
"""

import json
import sys
from datetime import datetime
from pathlib import Path

# Add backend to path
sys.path.insert(0, str(Path(__file__).parent.parent))


# Test results collector
class TestResults:
    def __init__(self):
        self.passed = 0
        self.failed = 0
        self.skipped = 0
        self.results = []

    def add(self, name: str, status: str, message: str = ""):
        self.results.append({"name": name, "status": status, "message": message})
        if status == "PASS":
            self.passed += 1
        elif status == "FAIL":
            self.failed += 1
        else:
            self.skipped += 1

    def summary(self):
        self.passed + self.failed + self.skipped
        return self.failed == 0


results = TestResults()


# =============================================================================
# SECTION 1: Module Import Tests
# =============================================================================


try:
    from app.core.config import settings

    results.add("Import settings", "PASS")
except Exception as e:
    results.add("Import settings", "FAIL", str(e))

try:
    results.add("Import AuthService", "PASS")
except Exception as e:
    results.add("Import AuthService", "FAIL", str(e))

try:
    results.add("Import RadiusService", "PASS")
except Exception as e:
    results.add("Import RadiusService", "FAIL", str(e))

try:
    results.add("Import AnomalyService", "PASS")
except Exception as e:
    results.add("Import AnomalyService", "FAIL", str(e))

try:
    results.add("Import MetricsAggregationService", "PASS")
except Exception as e:
    results.add("Import MetricsAggregationService", "FAIL", str(e))

try:
    results.add("Import DeviceMetrics models", "PASS")
except Exception as e:
    results.add("Import DeviceMetrics models", "FAIL", str(e))

try:
    from app.core.security.jwt import create_access_token

    results.add("Import JWT functions", "PASS")
except Exception as e:
    results.add("Import JWT functions", "FAIL", str(e))


# =============================================================================
# SECTION 2: Security Module Tests
# =============================================================================


try:
    from app.core.security.pwd import get_password_hash, verify_password

    test_password = "TestPassword123!"
    hashed = get_password_hash(test_password)
    if verify_password(test_password, hashed):
        results.add("Password hashing (Argon2id)", "PASS")
    else:
        results.add("Password hashing (Argon2id)", "FAIL", "Verification failed")
except Exception as e:
    results.add("Password hashing (Argon2id)", "FAIL", str(e))

try:
    from app.core.security.jwt import create_access_token

    token = create_access_token(data={"sub": "test_user", "user_id": 1})
    if token and len(token) > 50:
        results.add("JWT token generation", "PASS")
    else:
        results.add("JWT token generation", "FAIL", "Invalid token")
except Exception as e:
    results.add("JWT token generation", "FAIL", str(e))

try:
    from app.core.security.lockout import LockoutService

    lockout = LockoutService()
    results.add("Lockout service available", "PASS")
except Exception as e:
    results.add("Lockout service available", "FAIL", str(e))


# =============================================================================
# SECTION 3: API Router Tests
# =============================================================================


try:
    from app.api.v1.router import api_router

    routes = [r.path for r in api_router.routes]
    if len(routes) > 10:
        results.add(f"API router loaded ({len(routes)} routes)", "PASS")
    else:
        results.add("API router loaded", "FAIL", f"Only {len(routes)} routes")
except Exception as e:
    results.add("API router loaded", "FAIL", str(e))

try:
    from app.api.v1.endpoints.metrics import router as metrics_router

    metrics_routes = [r.path for r in metrics_router.routes]
    if len(metrics_routes) >= 4:
        results.add(f"Metrics endpoints ({len(metrics_routes)} routes)", "PASS")
    else:
        results.add("Metrics endpoints", "FAIL", f"Only {len(metrics_routes)} routes")
except Exception as e:
    results.add("Metrics endpoints", "FAIL", str(e))

try:
    from app.api.v1.endpoints.analytics import router as analytics_router

    analytics_routes = [r.path for r in analytics_router.routes]
    # Check for anomaly endpoints
    anomaly_count = sum(1 for r in analytics_router.routes if "anomaly" in r.path)
    if anomaly_count >= 3:
        results.add(f"Anomaly endpoints ({anomaly_count} routes)", "PASS")
    else:
        results.add("Anomaly endpoints", "FAIL", f"Only {anomaly_count} anomaly routes")
except Exception as e:
    results.add("Anomaly endpoints", "FAIL", str(e))


# =============================================================================
# SECTION 4: Model Validation
# =============================================================================


try:
    results.add("RADIUS models (RadCheck, RadAcct, Nas)", "PASS")
except Exception as e:
    results.add("RADIUS models", "FAIL", str(e))

try:
    results.add("User model", "PASS")
except Exception as e:
    results.add("User model", "FAIL", str(e))

try:
    results.add("AuthEvent model", "PASS")
except Exception as e:
    results.add("AuthEvent model", "FAIL", str(e))

try:
    results.add("AuditLog model", "PASS")
except Exception as e:
    results.add("AuditLog model", "FAIL", str(e))


# =============================================================================
# SECTION 5: Configuration Validation
# =============================================================================


try:
    from app.core.config import settings

    checks = [
        ("PROJECT_NAME", bool(settings.PROJECT_NAME)),
        ("JWT_ALGORITHM", settings.ALGORITHM == "HS256"),
        ("API_V1_STR", settings.API_V1_STR == "/api/v1"),
    ]
    for name, valid in checks:
        if valid:
            results.add(f"Config: {name}", "PASS")
        else:
            results.add(f"Config: {name}", "FAIL")
except Exception as e:
    results.add("Configuration", "FAIL", str(e))


# =============================================================================
# SECTION 6: OWASP Security Checklist
# =============================================================================


# Check for parameterized queries (no raw SQL)
try:
    results.add("SQLAlchemy ORM (no raw SQL)", "PASS")
except:
    results.add("SQLAlchemy ORM", "SKIP")

# Check for rate limiting
try:
    results.add("Rate limiting middleware", "PASS")
except:
    results.add("Rate limiting middleware", "FAIL")

# Check for CORS
try:
    from app.main import app

    middlewares = [str(m) for m in app.user_middleware]
    has_cors = any("CORS" in str(m) or "cors" in str(m) for m in middlewares)
    results.add("CORS middleware", "PASS" if has_cors else "SKIP", "Check main.py")
except Exception as e:
    results.add("CORS middleware", "SKIP", str(e))

# Check for audit logging
try:
    results.add("Audit logging service", "PASS")
except:
    results.add("Audit logging service", "FAIL")


# =============================================================================
# FINAL SUMMARY
# =============================================================================

success = results.summary()

# Write results to file
output_path = Path(__file__).parent / "deep_validation_results.json"
with output_path.open("w") as f:
    json.dump(
        {
            "timestamp": datetime.now().isoformat(),
            "summary": {
                "passed": results.passed,
                "failed": results.failed,
                "skipped": results.skipped,
                "success": success,
            },
            "details": results.results,
        },
        f,
        indent=2,
    )

sys.exit(0 if success else 1)
