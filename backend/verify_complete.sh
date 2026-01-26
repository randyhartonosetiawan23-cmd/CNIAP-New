#!/bin/bash
set -e

echo "=========================================="
echo "🚀 CNIAP COMPLETE FEATURE VERIFICATION"
echo "=========================================="
echo "Testing: Dashboard, RADIUS, AI, ML"
echo "Timestamp: $(date)"
echo ""

BASE_URL="http://127.0.0.1:8000"
USERNAME="admin_core"
PASSWORD="DevAdmin@Cniap2025!"

# Login and get token
echo "[1] Authenticating..."
TOKEN_RESPONSE=$(curl -s -X POST "$BASE_URL/api/v1/login/access-token" \
  -H "Content-Type: application/json" \
  -d '{"username": "'"$USERNAME"'", "password": "'"$PASSWORD"'"}')

if [[ $TOKEN_RESPONSE == *"access_token"* ]]; then
  TOKEN=$(echo $TOKEN_RESPONSE | grep -o '"access_token":"[^"]*' | cut -d'"' -f4)
  echo "✅ Authentication Successful"
else
  echo "❌ Authentication Failed"
  exit 1
fi

# Test Dashboard/User APIs
echo ""
echo "[2] Testing Dashboard APIs..."
echo "   👉 User Profile..."
curl -s -H "Authorization: Bearer $TOKEN" "$BASE_URL/api/v1/users/1" | grep -q '"id"' && echo "   ✅ User Profile: OK" || echo "   ❌ User Profile: FAILED"

# Test RADIUS
echo ""
echo "[3] Testing RADIUS APIs..."
echo "   👉 RADIUS Sessions..."
curl -s -H "Authorization: Bearer $TOKEN" "$BASE_URL/api/v1/radius/sessions?page=1&size=10" | grep -q '"data"' && echo "   ✅ RADIUS Sessions: OK" || echo "   ❌ RADIUS Sessions: FAILED"

# Test Metrics
echo ""
echo "[4] Testing Metrics APIs..."
echo "   👉 Metrics Devices..."
curl -s -H "Authorization: Bearer $TOKEN" "$BASE_URL/api/v1/metrics/devices" | grep -q '"status"' && echo "   ✅ Metrics Devices: OK" || echo "   ❌ Metrics Devices: FAILED"

# Test AI endpoints
echo ""
echo "[5] Testing AI/ML APIs..."
echo "   👉 AI Status..."
curl -s -H "Authorization: Bearer $TOKEN" "$BASE_URL/api/v1/ai/status" | grep -q '"ai_active"' && echo "   ✅ AI Status: OK" || echo "   ❌ AI Status: FAILED"

echo "   👉 AI Insights..."
curl -s -H "Authorization: Bearer $TOKEN" "$BASE_URL/api/v1/ai/insights" | grep -q '\[' && echo "   ✅ AI Insights: OK" || echo "   ❌ AI Insights: FAILED"

echo "   👉 AI Security Posture..."
curl -s -H "Authorization: Bearer $TOKEN" "$BASE_URL/api/v1/ai/security-posture" | grep -q '"risk_score"' && echo "   ✅ AI Security: OK" || echo "   ❌ AI Security: FAILED"

echo "   👉 AI Forecasts..."
curl -s -H "Authorization: Bearer $TOKEN" "$BASE_URL/api/v1/ai/forecasts" | grep -q '\[' && echo "   ✅ AI Forecasts: OK" || echo "   ❌ AI Forecasts: FAILED"

echo "   👉 AI Recommendations..."
curl -s -H "Authorization: Bearer $TOKEN" "$BASE_URL/api/v1/ai/recommendations" | grep -q '\[' && echo "   ✅ AI Recommendations: OK" || echo "   ❌ AI Recommendations: FAILED"

# Test Analytics
echo ""
echo "[6] Testing Analytics APIs..."
echo "   👉 Analytics Anomalies..."
ANALYTICS_RESULT=$(curl -s -H "Authorization: Bearer $TOKEN" "$BASE_URL/api/v1/analytics/anomalies")
if echo "$ANALYTICS_RESULT" | grep -q '"data"'; then
  echo "   ✅ Analytics Anomalies: OK"
elif echo "$ANALYTICS_RESULT" | grep -q '404'; then
  echo "   ⚠️  Analytics Anomalies: Endpoint not found (optional)"
else
  echo "   ❌ Analytics Anomalies: FAILED"
fi

# Test Zabbix (expected to fail gracefully)
echo ""
echo "[7] Testing Zabbix APIs (optional monitoring)..."
echo "   👉 Zabbix Problems..."
ZABBIX_RESULT=$(curl -s -H "Authorization: Bearer $TOKEN" "$BASE_URL/api/v1/zabbix/problems")
if echo "$ZABBIX_RESULT" | grep -q '502'; then
  echo "   ⚠️  Zabbix: Service unavailable (expected - schema not initialized)"
elif echo "$ZABBIX_RESULT" | grep -q '"data"'; then
  echo "   ✅ Zabbix: OK"
else
  echo "   ❌ Zabbix: Unexpected response"
fi

echo ""
echo "=========================================="
echo "✅ Verification Complete"
echo "=========================================="
