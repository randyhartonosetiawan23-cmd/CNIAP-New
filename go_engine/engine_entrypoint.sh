#!/bin/sh
set -e

# ==============================================================================
# CNIAP Engine Custom Entrypoint
# Purpose: Inject Custom CA for mTLS and drop privileges
# ==============================================================================

if [ -f "/app/certs/ca.crt" ]; then
    echo "[Entrypoint] Custom CA found. Injecting to OS Trust Store..."
    
    # Alpine (Go Engine) vs Debian (Rust Engine)
    if [ -d "/usr/local/share/ca-certificates" ]; then
        # Debian based
        cp /app/certs/ca.crt /usr/local/share/ca-certificates/cniap-ca.crt
        update-ca-certificates > /dev/null 2>&1
    elif [ -d "/usr/share/pki/trust/anchors" ]; then
        # Check other alpine versions if update-ca-certificates is different
        cp /app/certs/ca.crt /usr/local/share/ca-certificates/cniap-ca.crt
        update-ca-certificates > /dev/null 2>&1
    else
        # Alpine
        cp /app/certs/ca.crt /usr/local/share/ca-certificates/cniap-ca.crt
        update-ca-certificates > /dev/null 2>&1
    fi
    echo "[Entrypoint] Custom CA injected successfully."
else
    echo "[Entrypoint] No custom CA found at /app/certs/ca.crt. Skipping injection."
fi

# Drop privileges and execute the main process
# if su-exec exists (Alpine)
if command -v su-exec >/dev/null 2>&1; then
    exec su-exec nonroot:nonroot "$@"
# if gosu exists (Debian)
elif command -v gosu >/dev/null 2>&1; then
    exec gosu nonroot:nonroot "$@"
else
    # Fallback, just run it (should not happen if Dockerfile is configured correctly)
    echo "[Entrypoint] WARNING: su-exec or gosu not found! Running as current user."
    exec "$@"
fi
