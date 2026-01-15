#!/bin/bash
set -e

echo "======================================================================"
echo "STRICT VERIFICATION: CNIAP BACKEND (2026 STANDARDS)"
echo "======================================================================"

echo "[0/3] Ensuring Environment Dependencies..."
# Ensure venv is consistent with mounted pyproject.toml
uv sync --extra dev

echo "[1/3] Running Ruff Linter (Strict Mode)..."
# Ruff config in pyproject.toml handles strictness
uv run ruff check .

echo "[2/3] Running MyPy Type Checker (Strict Mode)..."
# We override pyproject.toml settings here for STRICT verification as requested
# --disallow-untyped-defs: All functions must have types
# --check-untyped-defs: Check inside untyped functions
# --no-implicit-optional: No 'None' without Optional[]
uv run mypy . --disallow-untyped-defs --check-untyped-defs --no-implicit-optional

echo "[3/3] Security Audit..."
uv run bandit -r app/ -c pyproject.toml

echo "======================================================================"
echo "VERIFICATION PASSED: Codebase is Clean & Secure."
echo "======================================================================"
