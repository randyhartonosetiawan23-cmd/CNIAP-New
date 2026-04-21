#!/bin/bash
set -e

# ==============================================================================
# CAMPUS NMS - Development Entrypoint (Secure Boot)
# ==============================================================================
# 1. Run Migrations (Ensure Schema Exists)
# 2. Seed Data (Ensure Super Admin Exists)
# 3. Start Server (Uvicorn with Auto-Reload optional)
# ==============================================================================

echo "[start-dev] 🚀 Starting CNIAP Enterprise Backend (Dev Mode)..."
export PYTHONUNBUFFERED=1

# NOTE: Dependencies are baked into the Docker image during build.
# uv sync is NOT run at startup because .venv is built by root in Dockerfile
# and cannot be modified by the non-root runtime user (nms_api).
# If you need to add a new dependency, rebuild the image with:
#   docker compose up -d --build backend

# 1. Wait for Critical Infrastructure (Strict Gate)
# NOTE: Using 5672 (Plain) for connectivity gate as SSL ports can cause race conditions in raw bash sockets
echo "[start-dev] ⏳ Waiting for RabbitMQ (${RABBITMQ_HOST:-rabbitmq}:5672) and Postgres (5432)..."
timeout 300 bash -c "until echo > /dev/tcp/${RABBITMQ_HOST:-rabbitmq}/5672; do sleep 1; done"
echo "[start-dev] ✅ RabbitMQ is UP."
timeout 300 bash -c 'until echo > /dev/tcp/db/5432; do sleep 1; done'
echo "[start-dev] ✅ Postgres is UP."

# 2. Database Migrations (Idempotent & Safe)
echo "[start-dev] 📦 Running Database Migrations..."
# Run safe migration script that handles 'already exists' errors
/app/.venv/bin/python scripts/safe_migrate.py
echo "[start-dev] ✅ Migrations Verified."

# 2. Seed Super Admin (using app.core.init_superadmin)
echo "[start-dev] 👤 Ensuring Super Admin Exists..."
/app/.venv/bin/python -c "import asyncio; from app.core.init_superadmin import ensure_superadmin_exists; asyncio.run(ensure_superadmin_exists())"
echo "[start-dev] ✅ Super Admin Check Complete."

# 3. Start Application
echo "[start-dev] 📡 Starting Uvicorn Server..."
# Using exec to replace shell with uvicorn process (signal handling)
exec /app/.venv/bin/python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 4
