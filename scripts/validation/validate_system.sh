#!/bin/bash
# Comprehensive System Validation Script
# Tests all critical system components

set -e

echo "=========================================================="
echo "🔍 CNIAP COMPREHENSIVE SYSTEM VALIDATION"
echo "=========================================================="
echo "Date: $(date '+%Y-%m-%d %H:%M:%S')"
echo ""

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

PASS=0
FAIL=0

test_check() {
    local name=$1
    local command=$2
    
    echo -n "  Testing $name... "
    if eval "$command" > /dev/null 2>&1; then
        echo -e "${GREEN}✅ PASS${NC}"
        ((PASS++))
    else
        echo -e "${RED}❌ FAIL${NC}"
        ((FAIL++))
    fi
}

echo "[1] Infrastructure Layer"
echo "──────────────────────────────────────────────────────────"
test_check "PostgreSQL Connection" "docker exec cniap-v2-db-timescale psql -U postgres -d db_cniap -c 'SELECT 1;'"
test_check "Redis Connectivity" "docker exec cniap-v2-cache-redis redis-cli -a 'dev_redis_pass_2026' PING | grep -q PONG"
test_check "RabbitMQ Health" "docker exec cniap-v2-broker-rabbitmq rabbitmq-diagnostics ping | grep -q 'Ping succeeded'"
test_check "Alembic Migration Tracking" "docker exec cniap-v2-db-timescale psql -U postgres -d db_cniap -c 'SELECT version_num FROM alembic_version;' | grep -q db94497f5ee3"
echo ""

echo "[2] Service Health Checks"
echo "──────────────────────────────────────────────────────────"
test_check "Backend Health Endpoint" "curl -sf http://localhost:8000/health | grep -q healthy"
test_check "Backend Metrics Endpoint" "curl -sf http://localhost:8000/metrics | grep -q 'http_requests_total'"
test_check "RADIUS Service Running" "docker ps | grep -q cniap-v2-auth-radius"
test_check "Rust Engine Running" "docker ps | grep -q cniap-v2-engine-rust"
test_check "Go Engine Running" "docker ps | grep -q cniap-v2-engine-go"
test_check "Frontend Running" "docker ps | grep -q cniap-v2-ui-frontend"
echo ""

echo "[3] Docker Service Health"
echo "──────────────────────────────────────────────────────────"
test_check "All Services Running" "docker ps --filter 'name=cniap-v2' --format '{{.Names}} {{.Status}}' | grep -q 'Up'"
test_check "No Zombie Containers" "! docker ps -a | grep -q 'Exited'"
test_check "Database Healthy Status" "docker inspect cniap-v2-db-timescale --format='{{.State.Health.Status}}' | grep -q healthy"
test_check "Redis Healthy Status" "docker inspect cniap-v2-cache-redis --format='{{.State.Health.Status}}' | grep -q healthy"
test_check "RabbitMQ Healthy Status" "docker inspect cniap-v2-broker-rabbitmq --format='{{.State.Health.Status}}' | grep -q healthy"
echo ""

echo "[4] Configuration Consistency"
echo "──────────────────────────────────────────────────────────"
test_check "Database Name Standardized" "grep -q 'POSTGRES_DB=db_cniap' deployment/environments/shared/common.env"
test_check "No Old DB Config" "! grep -q 'APPOSTGRES_DB' deployment/environments/shared/common.env"
test_check "Backend ENV Exists" "test -f deployment/environments/dev/backend.env"
test_check "Infrastructure ENV Exists" "test -f deployment/environments/dev/infrastructure.env"
echo ""

echo "[5] File System & Permissions"
echo "──────────────────────────────────────────────────────────"
test_check "Backend Source Accessible" "test -d backend/app"
test_check "Frontend Source Accessible" "test -d frontend/src"
test_check "Alembic Migrations Exist" "test -d backend/alembic/versions && ls -1 backend/alembic/versions/*.py | wc -l | grep -q '[1-9]'"
test_check "Docker Compose Config" "test -f deployment/docker-compose.dev.yml"
echo ""

echo "[6] Network Connectivity"
echo "──────────────────────────────────────────────────────────"
test_check "Backend Port 8000 Open" "nc -z localhost 8000"
test_check "Frontend Port 3000 Open" "nc -z localhost 3000"
test_check "RADIUS Port 1812 Open" "nc -zu localhost 1812"
test_check "Database Port 5432 Open" "nc -z localhost 5432"
test_check "Redis Port 6379 Open" "nc -z localhost 6379"
echo ""

echo "=========================================================="
echo "SUMMARY"
echo "=========================================================="
echo -e "${GREEN}PASSED: $PASS${NC}"
echo -e "${RED}FAILED: $FAIL${NC}"
echo ""

if [ $FAIL -eq 0 ]; then
    echo -e "${GREEN}✅ ALL TESTS PASSED - System is Healthy${NC}"
    exit 0
else
    echo -e "${RED}❌ SOME TESTS FAILED - Check above for details${NC}"
    exit 1
fi
