#!/bin/bash
# =============================================================================
# CNIAP Enterprise — Database Restore Script
# =============================================================================
# Usage:
#   ./restore.sh                           # restore latest dev backup
#   ./restore.sh backup_dev_20260303.sql.gz
#   ENVIRONMENT=prod ./restore.sh <file>   # restore to prod (requires --confirm)
#   ./restore.sh --list                    # list available backups
#
# WARNING: This script will DROP and recreate the target database!
#          Always run on a test system first.
# =============================================================================

set -euo pipefail

ENVIRONMENT="${ENVIRONMENT:-dev}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
LIST_ONLY=false
CONFIRMED=false
TARGET_FILE=""

# Parse arguments
for arg in "$@"; do
    case "$arg" in
        --list)    LIST_ONLY=true ;;
        --confirm) CONFIRMED=true ;;
        *.sql.gz)  TARGET_FILE="$arg" ;;
        --*)       echo "[WARN] Unknown option: $arg" ;;
    esac
done

# Container / DB config (mirrors backup.sh)
case "$ENVIRONMENT" in
    prod|production)
        DB_CONTAINER="${DB_CONTAINER:-cniap-v2-db-prod}"
        DB_USER="${DB_USER:-postgres}"
        DB_NAME="${DB_NAME:-db_cniap}"
        ;;
    staging)
        DB_CONTAINER="${DB_CONTAINER:-cniap-v2-db-staging}"
        DB_USER="${DB_USER:-postgres}"
        DB_NAME="${DB_NAME:-db_cniap}"
        ;;
    dev|*)
        DB_CONTAINER="${DB_CONTAINER:-cniap-v2-db-timescale}"
        DB_USER="${DB_USER:-postgres}"
        DB_NAME="${DB_NAME:-db_cniap}"
        ;;
esac

log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*"
}

# ---------------------------------------------------------------------------
# List backups
# ---------------------------------------------------------------------------

if [ "$LIST_ONLY" = true ]; then
    log "Available backups for environment '$ENVIRONMENT':"
    find "$BACKUP_DIR" -name "backup_${ENVIRONMENT}_*.sql.gz" 2>/dev/null | sort -r | while read -r f; do
        size=$(du -sh "$f" | cut -f1)
        checksum_ok="no checksum"
        if [ -f "${f}.sha256" ]; then
            if sha256sum --check "${f}.sha256" --status 2>/dev/null; then
                checksum_ok="checksum OK"
            else
                checksum_ok="CHECKSUM FAIL"
            fi
        fi
        echo "  $f  [$size]  $checksum_ok"
    done
    exit 0
fi

# ---------------------------------------------------------------------------
# Determine backup file to restore
# ---------------------------------------------------------------------------

if [ -z "$TARGET_FILE" ]; then
    TARGET_FILE=$(find "$BACKUP_DIR" -name "backup_${ENVIRONMENT}_*.sql.gz" 2>/dev/null | sort | tail -1)
    if [ -z "$TARGET_FILE" ]; then
        log "[ERROR] No backup found in $BACKUP_DIR for environment '$ENVIRONMENT'"
        log "[HINT]  Run: ./backup.sh first, or specify a file explicitly."
        exit 1
    fi
    log "Auto-selected latest backup: $TARGET_FILE"
fi

if [ ! -f "$TARGET_FILE" ]; then
    log "[ERROR] Backup file not found: $TARGET_FILE"
    exit 1
fi

# ---------------------------------------------------------------------------
# Safety confirmation for non-dev environments
# ---------------------------------------------------------------------------

if [[ "$ENVIRONMENT" != "dev" && "$CONFIRMED" != "true" ]]; then
    log "[SAFETY] Restoring to '$ENVIRONMENT' requires --confirm flag."
    log "         This will DROP database '$DB_NAME' on '$DB_CONTAINER'."
    log "         Run: ENVIRONMENT=$ENVIRONMENT $0 $TARGET_FILE --confirm"
    exit 1
fi

# Interactive confirmation for dev too
if [ "$CONFIRMED" != "true" ]; then
    echo ""
    echo "  WARNING: This will OVERWRITE database '$DB_NAME' on '$DB_CONTAINER'."
    echo "  Source:  $TARGET_FILE"
    echo ""
    echo -n "  Type 'yes' to confirm: "
    read -r confirm
    if [[ "$confirm" != "yes" ]]; then
        log "Restore cancelled."
        exit 0
    fi
fi

# ---------------------------------------------------------------------------
# Checksum verification
# ---------------------------------------------------------------------------

if [ -f "${TARGET_FILE}.sha256" ]; then
    log "Verifying checksum..."
    if sha256sum --check "${TARGET_FILE}.sha256" --status; then
        log "[OK] Checksum verified."
    else
        log "[ERROR] Checksum mismatch! Refusing to restore potentially corrupted backup."
        exit 1
    fi
else
    log "[WARN] No checksum file found. Proceeding without integrity check."
fi

# ---------------------------------------------------------------------------
# Pre-flight check
# ---------------------------------------------------------------------------

if ! docker ps --format '{{.Names}}' | grep -q "^${DB_CONTAINER}$"; then
    log "[ERROR] Container '$DB_CONTAINER' is not running."
    exit 1
fi

# ---------------------------------------------------------------------------
# Restore
# ---------------------------------------------------------------------------

log "===== CNIAP Restore — $ENVIRONMENT ====="
log "Source: $TARGET_FILE"
log "Target: $DB_CONTAINER / $DB_NAME"

# Terminate existing connections
log "Terminating existing connections to '$DB_NAME'..."
docker exec "$DB_CONTAINER" psql -U "$DB_USER" -d postgres \
    -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${DB_NAME}' AND pid <> pg_backend_pid();" \
    > /dev/null 2>&1 || true

# Drop and recreate
log "Dropping and recreating database '$DB_NAME'..."
docker exec "$DB_CONTAINER" psql -U "$DB_USER" -d postgres \
    -c "DROP DATABASE IF EXISTS \"${DB_NAME}\";" \
    -c "CREATE DATABASE \"${DB_NAME}\" OWNER \"${DB_USER}\";"

# Restore from backup (custom format via pg_restore)
log "Restoring from backup (this may take a few minutes)..."
gunzip -c "$TARGET_FILE" | docker exec -i "$DB_CONTAINER" \
    pg_restore -U "$DB_USER" -d "$DB_NAME" --no-owner --no-acl --exit-on-error

# ---------------------------------------------------------------------------
# Post-restore validation
# ---------------------------------------------------------------------------

TABLES=$(docker exec "$DB_CONTAINER" psql -U "$DB_USER" -d "$DB_NAME" -t \
    -c "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public';" 2>/dev/null | tr -d ' \n')

log "[OK] Restore complete. $TABLES tables found in '$DB_NAME'."
log "===== Restore finished ====="
