#!/bin/bash
set -e

# Permanent Fix for DB Migration: Load combined environment variables
# Placed in: campus-nms/run_migrations.sh
# Run from: anywhere (it resolves its own path)

# 1. Resolve Paths
# SCRIPT_DIR = /home/shin/deploy/campus-nms
SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" &> /dev/null && pwd )"
PROJECT_ROOT="$SCRIPT_DIR" 
ENV_DIR="$PROJECT_ROOT/deployment/environments/dev"

echo "Running from Project Root: $PROJECT_ROOT"
echo "Loading environment from: $ENV_DIR"

if [ ! -d "$ENV_DIR" ]; then
    echo "Error: Environment directory not found at $ENV_DIR"
    echo "Please check your deployment structure."
    exit 1
fi

# 2. Export Variables function
load_env() {
    echo "Loading $1..."
    set -a
    source "$1"
    set +a
}

# 3. Load Infrastructure (DB Creds) First
if [ -f "$ENV_DIR/infrastructure.env" ]; then
    load_env "$ENV_DIR/infrastructure.env"
else
    echo "Error: infrastructure.env missing"
    exit 1
fi

# 4. Load Backend Config (App Settings)
if [ -f "$ENV_DIR/backend.env" ]; then
    load_env "$ENV_DIR/backend.env"
else
    echo "Error: backend.env missing"
    exit 1
fi

# 5. Localhost Fallback (for running outside Docker)
# If we can't resolve the docker hostname 'db', assume localhost
# We skip the ping check if we are clearly not inside docker (could be improved)
if ! getent hosts "$POSTGRES_SERVER" > /dev/null; then
    echo "Notice: Docker service '$POSTGRES_SERVER' not resolvable. Defaulting to 127.0.0.1 for local migration."
    export POSTGRES_SERVER="127.0.0.1"
    export REDIS_HOST="127.0.0.1"
    export RABBITMQ_HOST="127.0.0.1"
fi

# 6. Run Alembic
echo "Applying Migrations..."
cd "$PROJECT_ROOT/backend"
# Use uv if available, else python directly
if command -v uv &> /dev/null; then
    uv run alembic upgrade head
else
    python3 -m alembic upgrade head
fi

echo "✅ Migrations Applied Successfully."
