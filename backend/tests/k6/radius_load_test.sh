#!/bin/bash
# RADIUS Load Test Script
# Tests concurrent RADIUS authentication capacity
# Usage: ./radius_load_test.sh [concurrent_users] [total_requests]

set -e

CONCURRENT=${1:-100}
TOTAL=${2:-500}
RADIUS_SERVER="localhost"
RADIUS_PORT="1812"
RADIUS_SECRET="${RADIUS_SECRET:-testing123}"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${YELLOW}========================================${NC}"
echo -e "${YELLOW}RADIUS Load Test - CNIAP Enterprise${NC}"
echo -e "${YELLOW}========================================${NC}"
echo ""
echo "Configuration:"
echo "  Concurrent users: $CONCURRENT"
echo "  Total requests:   $TOTAL"
echo "  RADIUS server:    $RADIUS_SERVER:$RADIUS_PORT"
echo ""

# Check if radtest is available
if ! command -v radtest &> /dev/null; then
    echo -e "${RED}Error: radtest not found. Install freeradius-utils.${NC}"
    exit 1
fi

# Create temp directory for results
TMPDIR=$(mktemp -d)
trap "rm -rf $TMPDIR" EXIT

# Test users (assumes radcheck has these users with Cleartext-Password)
# For production, create dedicated test users
TEST_USERS=(
    "loadtest1:LoadTest123!"
    "loadtest2:LoadTest123!"
    "loadtest3:LoadTest123!"
    "loadtest4:LoadTest123!"
    "loadtest5:LoadTest123!"
)

echo "Starting load test..."
echo ""

START_TIME=$(date +%s.%N)
SUCCESS=0
FAILED=0

# Function to run single auth test
run_auth() {
    local idx=$1
    local user_idx=$((idx % ${#TEST_USERS[@]}))
    local creds=${TEST_USERS[$user_idx]}
    local user=$(echo $creds | cut -d: -f1)
    local pass=$(echo $creds | cut -d: -f2)
    
    if radtest -t pap "$user" "$pass" "$RADIUS_SERVER" "$RADIUS_PORT" "$RADIUS_SECRET" > "$TMPDIR/result_$idx.txt" 2>&1; then
        echo "1" > "$TMPDIR/success_$idx"
    else
        echo "0" > "$TMPDIR/fail_$idx"
    fi
}

export -f run_auth
export RADIUS_SERVER RADIUS_PORT RADIUS_SECRET TMPDIR TEST_USERS

# Run concurrent tests using parallel (if available) or xargs
if command -v parallel &> /dev/null; then
    seq 1 $TOTAL | parallel -j $CONCURRENT run_auth {}
else
    # Fallback to background jobs
    for i in $(seq 1 $TOTAL); do
        run_auth $i &
        
        # Limit concurrent jobs
        while [ $(jobs -r | wc -l) -ge $CONCURRENT ]; do
            sleep 0.01
        done
    done
    wait
fi

END_TIME=$(date +%s.%N)

# Count results
SUCCESS=$(ls "$TMPDIR"/success_* 2>/dev/null | wc -l)
FAILED=$(ls "$TMPDIR"/fail_* 2>/dev/null | wc -l)
DURATION=$(echo "$END_TIME - $START_TIME" | bc)
RPS=$(echo "scale=2; $TOTAL / $DURATION" | bc)

echo ""
echo -e "${YELLOW}========================================${NC}"
echo -e "${YELLOW}RESULTS${NC}"
echo -e "${YELLOW}========================================${NC}"
echo ""
echo -e "Total requests:     $TOTAL"
echo -e "Duration:           ${DURATION}s"
echo -e "Requests/sec:       ${RPS}"
echo ""
echo -e "Success:            ${GREEN}$SUCCESS${NC}"
echo -e "Failed:             ${RED}$FAILED${NC}"
echo -e "Success rate:       $(echo "scale=2; $SUCCESS * 100 / $TOTAL" | bc)%"
echo ""

if [ $FAILED -gt 0 ]; then
    echo -e "${YELLOW}Sample failure output:${NC}"
    cat "$TMPDIR"/result_*.txt | grep -i "reject\|error\|timeout" | head -5
fi

echo ""
echo -e "${GREEN}Load test complete!${NC}"
