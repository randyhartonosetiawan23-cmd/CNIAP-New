#!/usr/bin/env python3
"""
Test Discovery Router Endpoints

Quick validation that router endpoints are properly configured.
"""

import sys


def test_imports():
    """Test that all imports work."""
    print("Testing imports...")

    try:
        from app.domains.topology.router import router

        print("✅ Router imported successfully")

        from app.domains.topology.schemas.discovery import (
            DevicePromoteRequest,
            DiscoveryScanRequest,
            DiscoveryScanResponse,
            DiscoveryScanResult,
            SNMPDeviceInfo,
        )

        print("✅ Discovery schemas imported successfully")

        from app.domains.topology.services.discovery_service import discovery_service

        print("✅ Discovery service imported successfully")

        return True
    except ImportError as e:
        print(f"❌ Import failed: {e}")
        return False


def test_router_routes():
    """Test that router has discovery endpoints."""
    print("\nTesting router endpoints...")

    try:
        from app.domains.topology.router import router

        routes = [route.path for route in router.routes]

        required_routes = [
            "/discovery/scan",
            "/discovery/scan/{request_id}",
            "/discovery/promote",
        ]

        missing_routes = []
        for route in required_routes:
            if route not in routes:
                missing_routes.append(route)
            else:
                print(f"✅ Found route: {route}")

        if missing_routes:
            print(f"❌ Missing routes: {missing_routes}")
            return False

        print(f"\n✅ All {len(required_routes)} discovery routes configured")
        return True

    except Exception as e:
        print(f"❌ Route check failed: {e}")
        return False


def test_service_methods():
    """Test that discovery service has required methods."""
    print("\nTesting service methods...")

    try:
        from app.domains.topology.services.discovery_service import discovery_service

        required_methods = [
            "start_network_scan",
            "check_scan_result",
            "process_discovery_results",
            "promote_to_nas",
        ]

        missing_methods = []
        for method in required_methods:
            if not hasattr(discovery_service, method):
                missing_methods.append(method)
            else:
                print(f"✅ Method exists: {method}")

        if missing_methods:
            print(f"❌ Missing methods: {missing_methods}")
            return False

        print(f"\n✅ All {len(required_methods)} service methods exist")
        return True

    except Exception as e:
        print(f"❌ Service method check failed: {e}")
        return False


def main():
    """Run all tests."""
    print("=" * 60)
    print("DISCOVERY ROUTER ENDPOINT VALIDATION")
    print("=" * 60)

    tests = [
        ("Import Test", test_imports),
        ("Router Routes Test", test_router_routes),
        ("Service Methods Test", test_service_methods),
    ]

    results = {}
    for name, test_func in tests:
        try:
            success = test_func()
            results[name] = "PASS" if success else "FAIL"
        except Exception as e:
            print(f"❌ Test exception in {name}: {e}")
            results[name] = "ERROR"

    print("\n" + "=" * 60)
    print("TEST SUMMARY")
    print("=" * 60)

    for name, result in results.items():
        status = "✅" if result == "PASS" else "❌"
        print(f"{status} {name}: {result}")

    failures = sum(1 for r in results.values() if r != "PASS")

    print("=" * 60)

    if failures == 0:
        print("\n🎉 All tests passed! Discovery endpoints ready.")
        sys.exit(0)
    else:
        print(f"\n❌ {failures} test(s) failed.")
        sys.exit(1)


if __name__ == "__main__":
    # Add backend to path
    sys.path.insert(0, "/home/shin/deploy/campus-nms/backend")

    main()
