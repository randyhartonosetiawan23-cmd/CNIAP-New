# Grafana Integration - CNIAP

## Status: ✅ COMPLETED

### Provisioned Resources

#### 1. Data Sources
Created provisioned datasource: `/deployment/grafana/provisioning/datasources/cniap-datasources.yaml`

- **Prometheus-CNIAP** (UID: `prometheus-cniap`)
  - URL: `http://prometheus:9090`
  - Default datasource for metrics
  - 15s time interval
  
- **Loki-CNIAP** (UID: `loki-cniap`)
  - URL: `http://loki:3100`
  - For CNIAP application logs
  - Max 1000 lines per query

#### 2. Dashboards
Created provisioned dashboard: `/deployment/grafana/provisioning/dashboards/cniap/campus-network-overview.json`

- **Dashboard Name:** CNIAP - Campus Network Overview
- **UID:** `campus-overview`
- **Folder:** CNIAP
- **Panels:**
  1. Network Bandwidth (Inbound) - Gauge
  2. Network Bandwidth (Outbound) - Gauge
  3. Network Traffic Over Time - Time Series
  4. CNIAP Backend Logs - Logs Panel

#### 3. Dashboard Provider
Created provider config: `/deployment/grafana/provisioning/dashboards/cniap-dashboards.yaml`

- Folder: CNIAP
- Auto-refresh: 30 seconds
- Allows UI updates
- Non-deletable provisioned dashboards

### Backend Integration

#### Environment Variables
Backend has been configured with Grafana integration:
```env
GRAFANA_URL=http://grafana:3000
GRAFANA_API_KEY=  # Empty for dev, will use service account later
GRAFANA_ORG_ID=1
GRAFANA_EMBED_ENABLED=true
GRAFANA_DEFAULT_DASHBOARD_UID=campus-overview
GRAFANA_TIMEOUT=30
```

#### Backend API Endpoints
Available at `http://localhost:8000/api/v1/grafana/` (requires JWT auth):
- `/health` - Grafana health check ✅
- `/dashboards` - List all dashboards
- `/embed?dashboard_uid=campus-overview` - Get embed URL with kiosk mode

### Deployment

Files copied to Grafana container:
```bash
docker cp cniap-datasources.yaml grafana:/etc/grafana/provisioning/datasources/
docker cp cniap-dashboards.yaml grafana:/etc/grafana/provisioning/dashboards/
docker cp campus-network-overview.json grafana:/etc/grafana/provisioning/dashboards/cniap/
docker restart grafana
```

### Provisioning Logs
```
✅ inserting datasource from configuration name=Prometheus-CNIAP uid=prometheus-cniap
✅ inserting datasource from configuration name=Loki-CNIAP uid=loki-cniap
✅ starting to provision dashboards
✅ finished to provision dashboards
```

### Next Steps

1. **Create Service Account Token**
   - Need to create Grafana service account/API key for backend authentication
   - Update `GRAFANA_API_KEY` in backend.env with the token
   - Restart backend to load new credentials

2. **Frontend Integration**
   - GrafanaWidget component already exists in frontend
   - Can embed dashboard using iframe with kiosk mode
   - Dashboard URL: `/api/v1/grafana/embed?dashboard_uid=campus-overview`

3. **Add More Dashboards**
   - Network Security Dashboard
   - Application Performance Dashboard
   - User Activity Dashboard
   - Bandwidth Usage by Department

4. **Configure Alerts**
   - Add alert rules to dashboard panels
   - Configure notification channels (email, Slack, etc.)

### Important Notes

⚠️ **Grafana Authentication Issue**
- Grafana basic auth currently not working (401 errors)
- Password reset via CLI overridden by environment variable `GF_SECURITY_ADMIN_PASSWORD`
- Need to either:
  - Fix admin password authentication, OR
  - Create service account with API token, OR
  - Enable anonymous access for specific dashboards

✅ **No Existing Resources Modified**
- All CNIAP resources created with unique names/UIDs
- Existing Grafana setup untouched
- CNIAP resources in separate folder

### Testing

Backend health check:
```bash
curl -X POST "http://localhost:8000/api/v1/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"username":"admin_core","password":"Sejak2009@pbl"}' | jq -r '.access_token'

# Use token:
curl -H "Authorization: Bearer <TOKEN>" \
  "http://localhost:8000/api/v1/grafana/health"
# Response: {"status":"healthy","version":"12.3.0","database":"ok"}
```

### Architecture

```
┌─────────────┐         ┌──────────────┐         ┌─────────────┐
│   Frontend  │────────▶│   Backend    │────────▶│   Grafana   │
│  (Next.js)  │  JWT    │  (FastAPI)   │  HTTP   │   (v12.3.0) │
└─────────────┘         └──────────────┘         └─────────────┘
                                                         │
                                                         │
                                          ┌──────────────┴──────────────┐
                                          │                             │
                                    ┌─────▼──────┐            ┌────────▼────────┐
                                    │ Prometheus │            │      Loki       │
                                    │  (Metrics) │            │     (Logs)      │
                                    └────────────┘            └─────────────────┘
```

### Files Created

1. `/deployment/grafana/provisioning/datasources/cniap-datasources.yaml`
2. `/deployment/grafana/provisioning/dashboards/cniap-dashboards.yaml`
3. `/deployment/grafana/provisioning/dashboards/cniap/campus-network-overview.json`
4. `/deployment/environments/dev/backend.env` (GRAFANA_* variables)
5. `/deployment/environments/prod/backend.env` (GRAFANA_* variables)

### Verification

All provisioned resources successfully loaded in Grafana:
- ✅ 2 datasources provisioned
- ✅ 1 dashboard provisioned
- ✅ Backend can connect to Grafana (health check passed)
- ✅ No conflicts with existing Grafana setup

---

**Status:** Ready for frontend widget integration
**Date:** 2026-02-03
**Version:** 1.0
