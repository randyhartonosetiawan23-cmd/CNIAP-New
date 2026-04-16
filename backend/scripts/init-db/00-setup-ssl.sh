#!/bin/bash
set -e

echo "[init-db] Copying SSL certificates and setting permissions..."
# Check if certificates are mounted
if [ -d "/var/lib/postgresql/certs_source" ]; then
    mkdir -p /var/lib/postgresql/certs
    cp /var/lib/postgresql/certs_source/* /var/lib/postgresql/certs/
    chown -R postgres:postgres /var/lib/postgresql/certs
    chmod 600 /var/lib/postgresql/certs/server.key
    chmod 644 /var/lib/postgresql/certs/server.crt /var/lib/postgresql/certs/ca.crt
    echo "[init-db] SSL certificates copied and permissions set."
else
    echo "[init-db] WARNING: No SSL certificates found at /var/lib/postgresql/certs_source!"
fi
