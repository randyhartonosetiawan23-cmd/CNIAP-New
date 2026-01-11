#!/bin/bash
# ============================================================================
# ZABBIX ADMIN PASSWORD INITIALIZATION
# ============================================================================
# Purpose: Auto-set Zabbix Admin password on first startup
# Security: Similar to backend superadmin init - runs ONCE on fresh DB
# 
# [SECURITY] This script updates the default Admin password in Zabbix DB
# Zabbix 7.x uses bcrypt hashing via pgcrypto extension
# ============================================================================

set -e

# Configuration from environment
ZABBIX_INIT_USER="${ZABBIX_INIT_USER:-Admin}"
ZABBIX_INIT_PASSWORD="${ZABBIX_INIT_PASSWORD:-ZbxSecure@Cniap2026!}"
MARKER_FILE="/var/lib/postgresql/data/.zabbix_password_initialized"

echo "[ZABBIX-INIT] Checking if password initialization is needed..."

# Skip if already initialized
if [ -f "$MARKER_FILE" ]; then
    echo "[ZABBIX-INIT] Password already initialized. Skipping."
    exit 0
fi

# Wait for Zabbix to populate the database (users table must exist)
echo "[ZABBIX-INIT] Waiting for Zabbix schema to be ready..."
for i in $(seq 1 60); do
    if psql -U postgres -d zabbix -c "SELECT 1 FROM users WHERE username='Admin' LIMIT 1;" &>/dev/null; then
        echo "[ZABBIX-INIT] Zabbix users table found."
        break
    fi
    echo "[ZABBIX-INIT] Waiting for users table... ($i/60)"
    sleep 5
done

# Check if Admin user exists
ADMIN_EXISTS=$(psql -U postgres -d zabbix -t -c "SELECT COUNT(*) FROM users WHERE username='Admin';")
if [ "$ADMIN_EXISTS" -lt 1 ]; then
    echo "[ZABBIX-INIT] Admin user not found. Zabbix might not be fully initialized yet."
    exit 0
fi

# Zabbix 7.x uses bcrypt via pgcrypto
# First ensure pgcrypto extension is available
psql -U postgres -d zabbix -c "CREATE EXTENSION IF NOT EXISTS pgcrypto;" || true

echo "[ZABBIX-INIT] Updating Admin password..."

# Zabbix 7.x password format: $2a$ bcrypt hash
# We need to hash the password using crypt with blowfish
psql -U postgres -d zabbix <<EOF
UPDATE users 
SET passwd = crypt('${ZABBIX_INIT_PASSWORD}', gen_salt('bf', 10))
WHERE username = '${ZABBIX_INIT_USER}';
EOF

if [ $? -eq 0 ]; then
    echo "[ZABBIX-INIT] ✅ Admin password updated successfully!"
    echo "[ZABBIX-INIT] Username: ${ZABBIX_INIT_USER}"
    echo "[ZABBIX-INIT] Password: ****** (from ZABBIX_INIT_PASSWORD env)"
    
    # Create marker file to prevent re-running
    touch "$MARKER_FILE"
    echo "[ZABBIX-INIT] Marker file created. Will not run again."
else
    echo "[ZABBIX-INIT] ❌ Failed to update Admin password!"
    exit 1
fi
