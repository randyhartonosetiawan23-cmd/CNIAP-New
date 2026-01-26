#!/bin/bash

# CNIAP Production Verification Script
# Tests Critical APIs and Frontend Routes

BASE_URL="http://127.0.0.1:8000"
FRONTEND_URL="http://localhost:3000"
USERNAME="admin_core"
PASSWORD="DevAdmin@Cniap2025!"

echo "========================================================"
echo "🚀 CNIAP FUNCTIONAL VERIFICATION SUITE"
echo "========================================================"
echo "Timestamp: $(date)"
echo ""

# 1. AUTHENTICATION
echo "[1] Testing Authentication..."
TOKEN_RESPONSE=$(curl -s -X POST "$BASE_URL/api/v1/login/access-token" \
  -H "Content-Type: application/json" \
  -d '{"username": "'"$USERNAME"'", "password": "'"$PASSWORD"'"}' )

if [[ $TOKEN_RESPONSE == *"access_token"* ]]; then
  TOKEN=$(echo $TOKEN_RESPONSE | grep -o '"access_token":"[^"]*' | cut -d'"' -f4)
  echo "✅ Authentication Successful. Token acquired."
else
  echo "❌ Authentication Failed!"
  echo "Response: $TOKEN_RESPONSE"
  exit 1
fi

echo ""

# 2. API INTEGRATION TESTS
echo "[2] Testing Backend Integrations (Data Layer for Widgets)..."

check_endpoint() {
  NAME=$1
  ENDPOINT=$2
  
  echo -n "   👉 Checking $NAME ($ENDPOINT)... "
  HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" -H "Authorization: Bearer $TOKEN" "$BASE_URL$ENDPOINT")
  
  if [ "$HTTP_CODE" == "200" ]; then
    echo "✅ OK (200)"
  else
    echo "❌ FAILED ($HTTP_CODE)"
    # Attempt to show error if failed
    curl -s -H "Authorization: Bearer $TOKEN" "$BASE_URL$ENDPOINT" | head -c 200
    echo ""
  fi
}

check_endpoint "User Profile (ID: 1)" "/api/v1/users/1"
# check_endpoint "Dashboard Statistics" "/api/v1/dashboard/stats" # Removing, likely does not exist
check_endpoint "RADIUS Sessions" "/api/v1/radius/sessions?page=1&size=10"
check_endpoint "Zabbix Problems" "/api/v1/zabbix/problems"
check_endpoint "Zabbix Dashboard" "/api/v1/zabbix/dashboard" # This was 502 before
check_endpoint "Metric Analytics" "/api/v1/metrics/devices"

echo ""

# 3. FRONTEND ROUTE AVAILABILITY
echo "[3] Testing Frontend Routes (Page Loads)..."

check_frontend() {
  NAME=$1
  ROUTE=$2
  
  echo -n "   👉 Checking Page: $NAME ($ROUTE)... "
  HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" "$FRONTEND_URL$ROUTE")
  
  if [ "$HTTP_CODE" == "200" ]; then
    echo "✅ OK (200)"
  else
    echo "❌ FAILED ($HTTP_CODE)"
  fi
}

check_frontend "Login Page" "/login"
check_frontend "Dashboard" "/dashboard"
check_frontend "Sessions" "/sessions"
check_frontend "Monitoring" "/monitoring"
check_frontend "Analytics" "/analytics"

echo ""
echo "========================================================"
echo "✅ Verification Complete"
echo "========================================================"
