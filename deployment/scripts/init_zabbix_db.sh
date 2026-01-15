#!/bin/bash
# ==============================================================================
# CAMPUS NMS - ZABBIX DATABASE INITIALIZATION SCRIPT
# ==============================================================================
# Purpose: Initialize Zabbix database schema on fresh deployments OR fix
#          corrupted/partial state where schema exists but users table is empty.
#
# When to use:
#   - Fresh build: Normally NOT NEEDED (Zabbix auto-inits empty DBs)
#   - After: "users table is empty" error - Run this to repair
#
# Usage: make init-zabbix
# ==============================================================================
set -e

ZABBIX_DB_CONTAINER="${ZABBIX_DB_CONTAINER:-cniap-v2-monitoring-db}"
ZABBIX_SERVER_IMAGE="${ZABBIX_SERVER_IMAGE:-zabbix/zabbix-server-pgsql:alpine-7.4.6}"
ZABBIX_DB_NAME="${ZABBIX_DB_NAME:-zabbix}"
ZABBIX_DB_USER="${ZABBIX_DB_USER:-postgres}"

echo "╔══════════════════════════════════════════════════════════════╗"
echo "║  Zabbix Database Diagnostic & Initialization                 ║"
echo "╚══════════════════════════════════════════════════════════════╝"

# Check if zabbix-db container is running
if ! docker ps --format '{{.Names}}' | grep -q "^${ZABBIX_DB_CONTAINER}$"; then
    echo "❌ Error: Container '${ZABBIX_DB_CONTAINER}' is not running."
    echo "   Please start the database first: docker compose up -d zabbix-db"
    exit 1
fi

# Check dbversion table (indicates schema was initialized)
DBVERSION_EXISTS=$(docker exec "${ZABBIX_DB_CONTAINER}" psql -U "${ZABBIX_DB_USER}" -d "${ZABBIX_DB_NAME}" -tAc \
    "SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_schema='public' AND table_name='dbversion');" 2>/dev/null || echo "f")

# Check users count
USER_COUNT=$(docker exec "${ZABBIX_DB_CONTAINER}" psql -U "${ZABBIX_DB_USER}" -d "${ZABBIX_DB_NAME}" -tAc \
    "SELECT COUNT(*) FROM users;" 2>/dev/null || echo "0")

echo ""
echo "📊 Database State:"
echo "   - dbversion table exists: ${DBVERSION_EXISTS}"
echo "   - users count: ${USER_COUNT}"
echo ""

# Decision logic
if [ "$DBVERSION_EXISTS" = "t" ] && [ "$USER_COUNT" -gt 0 ]; then
    echo "✅ Database is properly initialized!"
    echo "   Schema version and users exist. No action needed."
    exit 0
    
elif [ "$DBVERSION_EXISTS" = "f" ]; then
    echo "ℹ️  Fresh database detected (no schema)."
    echo "   Zabbix server will auto-initialize on next startup."
    echo "   If you want to force-init now, restart zabbix-server:"
    echo "   → docker compose restart zabbix-server"
    exit 0
    
elif [ "$DBVERSION_EXISTS" = "t" ] && [ "$USER_COUNT" = "0" ]; then
    echo "⚠️  CORRUPTED STATE: Schema exists but users table is empty!"
    echo ""
    echo "   This happens when previous init was interrupted."
    echo "   Solution: Drop and recreate the database, then restart Zabbix server."
    echo ""
    read -p "   Type 'RESET' to drop and recreate zabbix database: " confirm
    
    if [ "$confirm" = "RESET" ]; then
        echo ""
        echo "🗑️  Dropping database '${ZABBIX_DB_NAME}'..."
        docker exec "${ZABBIX_DB_CONTAINER}" psql -U "${ZABBIX_DB_USER}" -c "DROP DATABASE IF EXISTS ${ZABBIX_DB_NAME};"
        
        echo "🆕 Creating empty database '${ZABBIX_DB_NAME}'..."
        docker exec "${ZABBIX_DB_CONTAINER}" psql -U "${ZABBIX_DB_USER}" -c "CREATE DATABASE ${ZABBIX_DB_NAME};"
        
        echo "✅ Database reset complete!"
        echo ""
        echo "📋 Next: Restart Zabbix server to trigger auto-init:"
        echo "   → docker compose restart zabbix-server"
    else
        echo "⚡ Cancelled."
        exit 1
    fi
fi

