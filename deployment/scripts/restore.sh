#!/bin/bash
# Campus NMS - Database Restore Script
# Usage: ./restore.sh <backup_file.sql.gz>

set -e

BACKUP_FILE="$1"
CONTAINER_NAME="campus-nms-db-1"
DB_USER="campus_admin"
DB_NAME="campus_nms_db"

if [ -z "$BACKUP_FILE" ]; then
    echo "Usage: ./restore.sh <backup_file.sql.gz>"
    exit 1
fi

if [ ! -f "$BACKUP_FILE" ]; then
    echo "[ERROR] File not found: $BACKUP_FILE"
    exit 1
fi

echo "[WARNING] This will OVERWRITE database ${DB_NAME}. Continue? (y/N)"
read -r confirm
if [[ "$confirm" != "y" ]]; then
    echo "[INFO] Restore cancelled."
    exit 0
fi

echo "[INFO] Restoring from $BACKUP_FILE..."

# Unzip and pipe to psql
gunzip -c "$BACKUP_FILE" | docker exec -i "$CONTAINER_NAME" psql -U "$DB_USER" -d "$DB_NAME"

echo "[SUCCESS] Restore completed."
