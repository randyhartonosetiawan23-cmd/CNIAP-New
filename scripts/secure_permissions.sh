#!/bin/bash
# scripts/secure_permissions.sh
# Enforce secure file permissions for CNIAP (Zero Trust)

echo "🔒 Locking down sensitive file permissions..."

# 1. Secure .env files (Read/Write owner only)
find . -type f -name ".env*" -not -name "*.example" -exec chmod 600 {} \;
echo "✅ .env files set to 600"

# 2. Secure SSH keys and certs
find . -type f -name "*.pem" -exec chmod 600 {} \;
find . -type f -name "*.key" -exec chmod 600 {} \;
echo "✅ Private keys set to 600"

# 3. Secure RADIUS secrets
if [ -d "infrastructure/secrets" ]; then
    chmod 700 infrastructure/secrets
    find infrastructure/secrets -type f -exec chmod 600 {} \;
    echo "✅ Secrets directory locked down"
fi

# 4. Verify no world-writable files in backend/app
find backend/app -type f -perm -o+w -exec chmod o-w {} \;
echo "✅ Removed world-write permissions from app code"

echo "🛡️  File permission audit complete."
