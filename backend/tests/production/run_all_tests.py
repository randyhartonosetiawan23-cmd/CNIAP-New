#!/usr/bin/env python3
"""
Master Test Runner - CNIAP Enterprise
================================
Runs all production validation tests in sequence.

Run: python tests/production/run_all_tests.py
"""

import json
import subprocess
import sys
from datetime import datetime
from pathlib import Path

# Test directory
TEST_DIR = Path(__file__).parent


def run_test_script(script_name: str) -> dict:
    """Run a test script and return results."""
    script_path = TEST_DIR / script_name

    if not script_path.exists():
        return {"script": script_name, "status": "SKIP", "message": "Script not found"}

    try:
        result = subprocess.run(  # noqa: S603
            [sys.executable, str(script_path)],
            check=False,
            capture_output=True,
            text=True,
            timeout=300,  # 5 minute timeout
            cwd=str(TEST_DIR.parent.parent),  # backend dir
        )

        if result.stderr:
            pass

        return {
            "script": script_name,
            "status": "PASS" if result.returncode == 0 else "FAIL",
            "return_code": result.returncode,
            "output_lines": len(result.stdout.split("\n")),
        }

    except subprocess.TimeoutExpired:
        return {"script": script_name, "status": "FAIL", "message": "Timeout expired"}
    except Exception as e:
        return {"script": script_name, "status": "FAIL", "message": str(e)}


def main():
    """Run all production tests."""

    # List of test scripts to run in order
    test_scripts = [
        "infrastructure_tests.py",
        "api_tests.py",
        "security_tests.py",
    ]

    # Run all tests
    all_results = []
    for script in test_scripts:
        result = run_test_script(script)
        all_results.append(result)

    # Summary

    passed = sum(1 for r in all_results if r["status"] == "PASS")
    failed = sum(1 for r in all_results if r["status"] == "FAIL")
    skipped = sum(1 for r in all_results if r["status"] == "SKIP")

    for result in all_results:
        (
            "✅"
            if result["status"] == "PASS"
            else "❌"
            if result["status"] == "FAIL"
            else "⚠️"
        )

    # Save master results
    output_path = TEST_DIR / "master_results.json"
    with output_path.open("w") as f:
        json.dump(
            {
                "timestamp": datetime.now().isoformat(),
                "summary": {
                    "passed": passed,
                    "failed": failed,
                    "skipped": skipped,
                    "total": len(all_results),
                    "success": failed == 0,
                },
                "test_suites": all_results,
            },
            f,
            indent=2,
        )

    # Exit code
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
