#!/bin/bash
# FreeRADIUS Environment Variable Substitution
# Replaces %{env:VARNAME} with actual environment variable values
# This script is executed before FreeRADIUS starts

# Source environment
set -o allexport
[ -f /etc/environment ] && source /etc/environment
set +o allexport

# If INTERNAL_API_KEY is not set, fail securely
if [ -z "$INTERNAL_API_KEY" ]; then
    echo "ERROR: INTERNAL_API_KEY environment variable not set" >&2
    exit 1
fi

# Process the default site configuration
# Replace %{env:INTERNAL_API_KEY} with actual value
sed -i "s|%{env:INTERNAL_API_KEY}|${INTERNAL_API_KEY}|g" /etc/freeradius/sites-available/default
sed -i "s|%{env:INTERNAL_API_KEY}|${INTERNAL_API_KEY}|g" /etc/freeradius/sites-enabled/default

echo "✓ FreeRADIUS environment variables substituted"
exit 0
