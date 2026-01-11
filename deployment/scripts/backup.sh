#!/bin/bash
# Campus NMS - Automated Backup Script
# Usage: ./backup.sh

set -e

TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKUP_DIR="./backups"
CONTAINER_NAME="campus-nms-db-1"
DB_USER="campus_admin"
DB_NAME="campus_nms_db"

mkdir -p "$BACKUP_DIR"

echo "[INFO] Starting backup for ${DB_NAME} at ${TIMESTAMP}..."

# Dump database from container
docker exec -t "$CONTAINER_NAME" pg_dump -U "$DB_USER" "$DB_NAME" | gzip > "${BACKUP_DIR}/backup_${TIMESTAMP}.sql.gz"

# Retention policy: Keep last 7 days
find "$BACKUP_DIR" -name "backup_*.sql.gz" -mtime +7 -delete

echo "[SUCCESS] Backup completed: ${BACKUP_DIR}/backup_${TIMESTAMP}.sql.gz"
