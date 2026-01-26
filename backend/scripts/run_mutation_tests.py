#!/usr/bin/env python3
"""
Mutation Testing Script for CNIAP Enterprise

Runs mutation testing on critical modules with mutmut.
Target: 60% mutation score

Usage:
    python scripts/run_mutation_tests.py --module auth
    python scripts/run_mutation_tests.py --all
"""

import argparse
import subprocess
import sys
from pathlib import Path

# Critical modules to test
CRITICAL_MODULES = {
    "auth": "app/domains/identity/services/auth_service.py",
    "password": "app/domains/identity/services/password_service.py",
    "user": "app/domains/identity/services/user_service.py",
    "mfa": "app/domains/identity/services/mfa_service.py",
    "security": "app/security/manager.py",
    "session": "app/domains/identity/services/session_service.py",
}


def run_mutmut(paths: list[str], use_coverage: bool = True) -> int:
    """Run mutmut on specified paths."""
    cmd = ["uv", "run", "mutmut", "run"]
    
    for path in paths:
        cmd.extend(["--paths-to-mutate", path])
    
    if use_coverage:
        cmd.append("--use-coverage")
    
    cmd.append("--no-progress")
    
    print(f"Running: {' '.join(cmd)}")
    result = subprocess.run(cmd, cwd=Path(__file__).parent.parent)
    return result.returncode


def show_results() -> None:
    """Display mutation test results."""
    subprocess.run(["uv", "run", "mutmut", "results"])
    
    print("\n" + "=" * 60)
    print("To view survivors: uv run mutmut show")
    print("To generate HTML report: uv run mutmut html")
    print("=" * 60)


def main() -> int:
    parser = argparse.ArgumentParser(description="Run mutation tests")
    parser.add_argument(
        "--module",
        choices=list(CRITICAL_MODULES.keys()),
        help="Test specific critical module"
    )
    parser.add_argument(
        "--all",
        action="store_true",
        help="Test all critical modules (slow)"
    )
    parser.add_argument(
        "--no-coverage",
        action="store_true",
        help="Don't use coverage filter (slower)"
    )
    
    args = parser.parse_args()
    
    if not args.module and not args.all:
        parser.print_help()
        return 1
    
    # Determine paths to test
    if args.all:
        paths = list(CRITICAL_MODULES.values())
        print("Testing all critical modules...")
    else:
        paths = [CRITICAL_MODULES[args.module]]
        print(f"Testing module: {args.module}")
    
    # Run mutation tests
    returncode = run_mutmut(paths, use_coverage=not args.no_coverage)
    
    # Show results
    show_results()
    
    return returncode


if __name__ == "__main__":
    sys.exit(main())
