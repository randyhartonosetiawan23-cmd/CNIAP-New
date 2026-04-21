#!/bin/bash
# ==============================================================================
# CNIAP DevLab Baseline Snapshot Script
# Purpose: Capture the state of the infrastructure before hardening.
# ==============================================================================

set -e

TIMESTAMP=$(date +%Y%m%d_%H%M%S)
LOG_DIR="./lab_snapshots"
mkdir -p "$LOG_DIR"
SNAPSHOT_FILE="$LOG_DIR/snapshot_$TIMESTAMP.log"

echo "=== CNIAP Baseline Snapshot ($TIMESTAMP) ===" | tee -a "$SNAPSHOT_FILE"

# 1. Container Status
echo -e "\n[1] Docker Container Status:" | tee -a "$SNAPSHOT_FILE"
docker compose -p cniap-v2 -f deployment/docker-compose.dev.yml ps --format "table {{.Names}}\t{{.Status}}\t{{.Health}}" | tee -a "$SNAPSHOT_FILE"

# 2. Backend Health
echo -e "\n[2] Backend API Health:" | tee -a "$SNAPSHOT_FILE"
curl -s http://localhost:8000/health | tee -a "$SNAPSHOT_FILE"
echo "" | tee -a "$SNAPSHOT_FILE"

# 3. Database Table Counts
echo -e "\n[3] Database Statistics (Live Tuples):" | tee -a "$SNAPSHOT_FILE"
docker exec cniap-v2-db-timescale psql -U postgres -d db_cniap -c "
SELECT relname, n_live_tup 
FROM pg_stat_user_tables 
WHERE relname IN ('radcheck', 'radreply', 'radusergroup', 'radacct', 'nas', 'vouchers', 'voucher_templates', 'voucher_batches')
ORDER BY relname;" | tee -a "$SNAPSHOT_FILE"

# 4. Redis Key Count
echo -e "\n[4] Redis Cache Overview:" | tee -a "$SNAPSHOT_FILE"
# Need to get password from env or assume dev default
REDIS_PASS="dev_redis_pass_2025"
docker exec cniap-v2-cache-redis redis-cli -a "$REDIS_PASS" --no-auth-warning DBSIZE | xargs -I {} echo "Total Keys: {}" | tee -a "$SNAPSHOT_FILE"

# 5. RabbitMQ Queue Status
echo -e "\n[5] RabbitMQ Queue Status:" | tee -a "$SNAPSHOT_FILE"
docker exec cniap-v2-broker-rabbitmq rabbitmqctl list_queues name messages consumers | tee -a "$SNAPSHOT_FILE"

echo -e "\n=== Snapshot Complete: $SNAPSHOT_FILE ===" | tee -a "$SNAPSHOT_FILE"
