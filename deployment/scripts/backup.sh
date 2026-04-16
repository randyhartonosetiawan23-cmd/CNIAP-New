#!/bin/bash
# =============================================================================
# CNIAP Enterprise — Automated Backup Script
# =============================================================================
# Usage:
#   ./backup.sh                    # dev environment (default)
#   ENVIRONMENT=prod ./backup.sh   # production
#   ./backup.sh --verify           # verify last backup
#   ./backup.sh --dry-run          # print what would be done
#
# Required environment variables (or auto-detected defaults):
#   ENVIRONMENT      dev | staging | prod  (default: dev)
#   DB_CONTAINER     Docker container name for PostgreSQL
#   DB_USER          PostgreSQL username
#   DB_NAME          PostgreSQL database name
#   BACKUP_DIR       Directory to store backups (default: ./backups)
#   RETENTION_DAYS   Days to keep backups (default: 7)
# =============================================================================

set -euo pipefail

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------

ENVIRONMENT="${ENVIRONMENT:-dev}"
RETENTION_DAYS="${RETENTION_DAYS:-7}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
LOG_DIR="${BACKUP_DIR}/logs"
DRY_RUN=false
VERIFY_ONLY=false

# Parse arguments
for arg in "$@"; do
    case "$arg" in
        --dry-run) DRY_RUN=true ;;
        --verify)  VERIFY_ONLY=true ;;
        *) echo "[WARN] Unknown argument: $arg" ;;
    esac
done

# Container and DB names per environment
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

TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKUP_FILE="${BACKUP_DIR}/backup_${ENVIRONMENT}_${TIMESTAMP}.sql.gz"
CHECKSUM_FILE="${BACKUP_FILE}.sha256"

# ---------------------------------------------------------------------------
# Logging
# ---------------------------------------------------------------------------

mkdir -p "$BACKUP_DIR" "$LOG_DIR"
LOG_FILE="${LOG_DIR}/backup_${TIMESTAMP}.log"

log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*" | tee -a "$LOG_FILE"
}

# ---------------------------------------------------------------------------
# Pre-flight checks
# ---------------------------------------------------------------------------

preflight_check() {
    log "Pre-flight: environment=$ENVIRONMENT  container=$DB_CONTAINER  db=$DB_NAME"

    if ! docker ps --format '{{.Names}}' | grep -q "^${DB_CONTAINER}$"; then
        log "[ERROR] Container '$DB_CONTAINER' is not running."
        log "[HINT]  Available containers: $(docker ps --format '{{.Names}}' | grep -i 'db\|postgres' || echo 'none')"
        exit 1
    fi

    if ! docker exec "$DB_CONTAINER" pg_isready -U "$DB_USER" -d "$DB_NAME" -q; then
        log "[ERROR] PostgreSQL is not accepting connections in $DB_CONTAINER"
        exit 1
    fi

    log "[OK] Pre-flight checks passed."
}

# ---------------------------------------------------------------------------
# Backup
# ---------------------------------------------------------------------------

do_backup() {
    log "Starting backup: $BACKUP_FILE"

    if [ "$DRY_RUN" = true ]; then
        log "[DRY-RUN] Would run: docker exec -t $DB_CONTAINER pg_dump -U $DB_USER -Fc $DB_NAME | gzip > $BACKUP_FILE"
        log "[DRY-RUN] Skipping actual dump."
        return 0
    fi

    # Dump in custom format (faster restore, supports partial restore)
    docker exec -t "$DB_CONTAINER" \
        pg_dump -U "$DB_USER" -Fc --no-password "$DB_NAME" \
        | gzip > "$BACKUP_FILE"

    local size
    size=$(du -sh "$BACKUP_FILE" | cut -f1)
    log "[OK] Backup written: $BACKUP_FILE ($size)"

    # SHA-256 checksum for integrity verification
    sha256sum "$BACKUP_FILE" > "$CHECKSUM_FILE"
    log "[OK] Checksum: $(cat "$CHECKSUM_FILE")"
}

# ---------------------------------------------------------------------------
# Verify
# ---------------------------------------------------------------------------

do_verify() {
    local latest
    latest=$(find "$BACKUP_DIR" -name "backup_${ENVIRONMENT}_*.sql.gz" | sort | tail -1)

    if [ -z "$latest" ]; then
        log "[ERROR] No backup found in $BACKUP_DIR for environment '$ENVIRONMENT'"
        exit 1
    fi

    log "Verifying: $latest"

    # Checksum integrity
    local checksum_path="${latest}.sha256"
    if [ -f "$checksum_path" ]; then
        if sha256sum --check "$checksum_path" --status; then
            log "[OK] Checksum verified."
        else
            log "[ERROR] Checksum mismatch! Backup may be corrupted."
            exit 1
        fi
    else
        log "[WARN] No checksum file found: $checksum_path"
    fi

    # Structural integrity — list objects in the dump without restoring
    local restore_list
    restore_list=$(gunzip -c "$latest" | docker exec -i "$DB_CONTAINER" \
        pg_restore --list 2>/dev/null | wc -l)

    if [ "$restore_list" -gt 0 ]; then
        log "[OK] Dump is valid. Contains $restore_list restorable objects."
    else
        log "[ERROR] Dump appears empty or unreadable."
        exit 1
    fi
}

# ---------------------------------------------------------------------------
# Retention cleanup
# ---------------------------------------------------------------------------

cleanup_old_backups() {
    local count
    count=$(find "$BACKUP_DIR" -name "backup_${ENVIRONMENT}_*.sql.gz" -mtime "+${RETENTION_DAYS}" -print | wc -l)
    if [ "$count" -gt 0 ]; then
        find "$BACKUP_DIR" -name "backup_${ENVIRONMENT}_*.sql.gz" -mtime "+${RETENTION_DAYS}" -delete
        find "$BACKUP_DIR" -name "backup_${ENVIRONMENT}_*.sql.gz.sha256" -mtime "+${RETENTION_DAYS}" -delete
        log "[OK] Removed $count backup(s) older than $RETENTION_DAYS days."
    else
        log "[OK] No old backups to remove."
    fi
}

# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

log "===== CNIAP Backup Script — ENVIRONMENT=$ENVIRONMENT ====="

if [ "$VERIFY_ONLY" = true ]; then
    preflight_check
    do_verify
    log "===== Verification complete ====="
    exit 0
fi

preflight_check
do_backup
if [ "$DRY_RUN" = false ]; then
    do_verify
    cleanup_old_backups
fi

log "===== Backup complete ====="

