#!/bin/bash
set -e

# ==============================================================================
# CAMPUS NMS - Production Entrypoint (High Availability)
# ==============================================================================
# 1. Run Migrations (Safe & Idempotent)
# 2. Start Server with Multi-Worker (Gunicorn/Uvicorn)
# ==============================================================================

echo "[start-prod] 🚀 Starting CNIAP Enterprise Backend (Production Mode)..."
export PYTHONUNBUFFERED=1

# 1. Database Migrations
echo "[start-prod] 📦 Verifying Database Schema..."
python scripts/safe_migrate.py

# 2. Seed Super Admin 
echo "[start-prod] 👤 Ensuring Super Admin Exists..."
python -m app.core.init_superadmin

# 3. Calculate Workers
# Formula: (2 x CPU Cores) + 1
# For Docker, we usually set this via env var or use a fixed number based on limits.
# We'll use 4 workers as a balanced default for enterprise deployment.
WORKERS=${BACKEND_WORKERS:-4}

echo "[start-prod] 📡 Starting Production Server with ${WORKERS} workers..."

# [SECURITY] Running without --reload, with explicit worker count
exec python -m uvicorn app.main:app \
    --host 0.0.0.0 \
    --port 8000 \
    --workers "$WORKERS" \
    --loop uvloop \
    --http httptools \
    --no-access-log \
    --log-level info
