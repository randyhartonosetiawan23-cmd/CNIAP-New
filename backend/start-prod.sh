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
# Optimized default: 3 workers (Balanced for 2.0 CPU / 3GB RAM limits)
WORKERS=${BACKEND_WORKERS:-3}

echo "[start-prod] 📡 Starting Production Server with ${WORKERS} gunicorn workers..."

# [SECURITY] Running with Gunicorn (Process Manager) + Uvicorn (ASGI Worker)
# - loop: uvloop (high performance)
# - http: httptools
# - access-log: disabled for performance
exec gunicorn app.main:app \
    --bind 0.0.0.0:8000 \
    --workers "$WORKERS" \
    --worker-class uvicorn.workers.UvicornWorker \
    --timeout 120 \
    --graceful-timeout 30 \
    --keep-alive 5 \
    --access-logfile - \
    --error-logfile - \
    --log-level info
