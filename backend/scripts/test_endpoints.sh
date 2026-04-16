#!/bin/bash
# CNIAP Enterprise API Endpoint Testing Script
# Usage: ./test_endpoints.sh

BASE_URL="http://localhost:8000"
TOKEN=""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Stats
PASSED=0
FAILED=0
SKIPPED=0

log_pass() { echo -e "${GREEN}✓ PASS${NC}: $1"; ((PASSED++)); }
log_fail() { echo -e "${RED}✗ FAIL${NC}: $1 - $2"; ((FAILED++)); }
log_skip() { echo -e "${YELLOW}○ SKIP${NC}: $1"; ((SKIPPED++)); }
log_info() { echo -e "  INFO: $1"; }

# Get auth token
get_token() {
    echo "=== Authenticating ==="
    RESPONSE=$(curl -s "${BASE_URL}/api/v1/login/access-token" \
        -X POST \
        -d "username=shin@campus.nms&password=TestPass123!" \
        -H "Content-Type: application/x-www-form-urlencoded")

    # Extract token using grep and sed (no jq dependency)
    TOKEN=$(echo "$RESPONSE" | grep -o '"access_token":"[^"]*"' | sed 's/"access_token":"//;s/"$//')

    if [ -n "$TOKEN" ]; then
        log_pass "Login - Got access token"
    else
        log_fail "Login" "Could not get token: $RESPONSE"
        exit 1
    fi
}

# Test endpoint helper
test_endpoint() {
    local METHOD=$1
    local ENDPOINT=$2
    local DESCRIPTION=$3
    local DATA=$4
    local EXPECTED_STATUS=$5

    # Default expected status
    if [ -z "$EXPECTED_STATUS" ]; then
        EXPECTED_STATUS=200
    fi

    # Build curl command
    if [ "$METHOD" == "GET" ]; then
        RESPONSE=$(curl -s -w "\n%{http_code}" \
            -H "Authorization: Bearer $TOKEN" \
            -H "Content-Type: application/json" \
            "${BASE_URL}${ENDPOINT}")
    elif [ "$METHOD" == "POST" ]; then
        RESPONSE=$(curl -s -w "\n%{http_code}" \
            -X POST \
            -H "Authorization: Bearer $TOKEN" \
            -H "Content-Type: application/json" \
            -d "$DATA" \
            "${BASE_URL}${ENDPOINT}")
    elif [ "$METHOD" == "PATCH" ]; then
        RESPONSE=$(curl -s -w "\n%{http_code}" \
            -X PATCH \
            -H "Authorization: Bearer $TOKEN" \
            -H "Content-Type: application/json" \
            -d "$DATA" \
            "${BASE_URL}${ENDPOINT}")
    elif [ "$METHOD" == "DELETE" ]; then
        RESPONSE=$(curl -s -w "\n%{http_code}" \
            -X DELETE \
            -H "Authorization: Bearer $TOKEN" \
            -H "Content-Type: application/json" \
            "${BASE_URL}${ENDPOINT}")
    fi

    # Extract status code (last line)
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)
    BODY=$(echo "$RESPONSE" | sed '$d')

    if [ "$HTTP_CODE" == "$EXPECTED_STATUS" ]; then
        log_pass "$DESCRIPTION ($METHOD $ENDPOINT)"
    else
        log_fail "$DESCRIPTION ($METHOD $ENDPOINT)" "Expected $EXPECTED_STATUS, got $HTTP_CODE - $BODY"
    fi
}

# Health check
test_health() {
    echo ""
    echo "=== Health Check ==="
    RESPONSE=$(curl -s "${BASE_URL}/health")
    if echo "$RESPONSE" | grep -q "healthy"; then
        log_pass "Health endpoint"
    else
        log_fail "Health endpoint" "$RESPONSE"
    fi
}

# Test Auth/Login endpoints
test_auth() {
    echo ""
    echo "=== Auth Endpoints ==="
    test_endpoint "POST" "/api/v1/login/test-token" "Test Token" "" 200
    test_endpoint "GET" "/api/v1/login/me" "Get Current User" "" 200
}

# Test User endpoints
test_users() {
    echo ""
    echo "=== User Endpoints ==="
    test_endpoint "GET" "/api/v1/users/" "List Users" "" 200
}

# Test Role endpoints
test_roles() {
    echo ""
    echo "=== Role Endpoints ==="
    test_endpoint "GET" "/api/v1/roles/" "List Roles" "" 200
}

# Test NAS endpoints
test_nas() {
    echo ""
    echo "=== RADIUS NAS Endpoints ==="
    test_endpoint "GET" "/api/v1/radius/nas" "List NAS" "" 200
    test_endpoint "GET" "/api/v1/radius/users" "List RADIUS Users" "" 200
    test_endpoint "GET" "/api/v1/radius/sessions/active" "Active Sessions" "" 200
    test_endpoint "GET" "/api/v1/radius/sessions/count" "Session Counts" "" 200
}

# Test Billing endpoints
test_billing() {
    echo ""
    echo "=== Billing Endpoints ==="
    test_endpoint "GET" "/api/v1/billing/bandwidth-profiles" "List Bandwidth Profiles" "" 200
    test_endpoint "GET" "/api/v1/billing/internet-plans" "List Internet Plans" "" 200
}

# Test Topology endpoints
test_topology() {
    echo ""
    echo "=== Topology Endpoints ==="
    test_endpoint "GET" "/api/v1/topology/sites" "List Sites" "" 200
    test_endpoint "GET" "/api/v1/topology/rooms" "List Rooms" "" 200
    test_endpoint "GET" "/api/v1/topology/racks" "List Racks" "" 200
    test_endpoint "GET" "/api/v1/topology/visual" "Get Topology Graph" "" 200
}

# Test IPAM endpoints
test_ipam() {
    echo ""
    echo "=== IPAM Endpoints ==="
    test_endpoint "GET" "/api/v1/ipam/vlans" "List VLANs" "" 200
}

# Test Policy endpoints
test_policy() {
    echo ""
    echo "=== Policy Endpoints ==="
    test_endpoint "GET" "/api/v1/policy/rules" "List Policy Rules" "" 200
}

# Test Automation endpoints
test_automation() {
    echo ""
    echo "=== Automation Endpoints ==="
    test_endpoint "GET" "/api/v1/automation/templates" "List Config Templates" "" 200
}

# Test Audit endpoints
test_audit() {
    echo ""
    echo "=== Audit Endpoints ==="
    test_endpoint "GET" "/api/v1/audit/logs" "List Audit Logs" "" 200
    test_endpoint "GET" "/api/v1/audit/ip-rules" "List IP Access Rules" "" 200
}

# Test Analytics endpoints
test_analytics() {
    echo ""
    echo "=== Analytics Endpoints ==="
    test_endpoint "GET" "/api/v1/analytics/dashboard/summary" "Dashboard Summary" "" 200
}

# Test Payment endpoints
test_payment() {
    echo ""
    echo "=== Payment Endpoints ==="
    test_endpoint "GET" "/api/v1/payment/methods" "List Payment Methods" "" 200
}

# Print summary
print_summary() {
    echo ""
    echo "=================================="
    echo "         TEST SUMMARY"
    echo "=================================="
    echo -e "${GREEN}Passed: $PASSED${NC}"
    echo -e "${RED}Failed: $FAILED${NC}"
    echo -e "${YELLOW}Skipped: $SKIPPED${NC}"
    echo "Total: $((PASSED + FAILED + SKIPPED))"
    echo "=================================="
}

# Main
main() {
    echo "=================================="
    echo "  CNIAP Enterprise API Test Suite"
    echo "=================================="

    test_health
    get_token

    test_auth
    test_users
    test_roles
    test_nas
    test_billing
    test_topology
    test_ipam
    test_policy
    test_automation
    test_audit
    test_analytics
    test_payment

    print_summary

    # Exit with error if any tests failed
    if [ $FAILED -gt 0 ]; then
        exit 1
    fi
}

main
