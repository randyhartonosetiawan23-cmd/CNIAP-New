# CNIAP Implementation Plan

## Goal
Transform CNIAP Enterprise into comprehensive Campus Network Intelligence & Access Platform (CNIAP) - equivalent to SolarWinds NPM + RadiusDesk++ for campus networks.

## User Review Required

> [!IMPORTANT]
> **Phased Approach**: This is a large transformation planned over 6 phases. Review phase priorities and adjust timeline based on business needs.

> [!WARNING]
> **Breaking Changes**: Phase 1 (AAA Platform) will require FreeRADIUS configuration changes and potential user migration from existing systems.

> [!CAUTION]
> **Database Migrations**: Multiple phases include schema changes. Backup strategy required before each migration.

## Proposed Changes

### Phase 0: Hardening & Foundation (2-3 weeks)

#### Backend Security Enhancements

##### [MODIFY] [deps.py](file:///home/shin/deploy/campus-nms/backend/app/api/deps.py)
- Add MFA verification checks for high-privilege roles
- Implement API key authentication alongside JWT

##### [NEW] [encryption.py](file:///home/shin/deploy/campus-nms/backend/app/core/encryption.py)
- Column-level encryption for sensitive fields (secrets, keys)
- `EncryptedString` SQLAlchemy type

##### [NEW] [models/api_key.py](file:///home/shin/deploy/campus-nms/backend/app/models/api_key.py)
```python
APIKey:
  - key_hash (bcrypt)
  - scope (read-only, radius-admin, ipam-write)
  - user_id, name, description
  - expires_at, last_used_at
  - enabled
```

##### [MODIFY] [middleware/security.py](file:///home/shin/deploy/campus-nms/backend/app/middleware/security.py)
- Add request signing verification for webhooks
- Implement IP whitelisting for admin routes (optional)

##### [NEW] [endpoints/api_keys.py](file:///home/shin/deploy/campus-nms/backend/app/api/v1/endpoints/api_keys.py)
```
POST   /api/v1/api-keys          # Generate new key
GET    /api/v1/api-keys          # List keys (masked)
DELETE /api/v1/api-keys/{id}     # Revoke key
POST   /api/v1/api-keys/{id}/rotate # Rotate key
```

##### [MODIFY] [docs/Security.md](file:///home/shin/deploy/campus-nms/docs/Security.md)
- Document OWASP Top 10 mitigation mapping
- Document ASVS compliance per module

---

### Phase 1: AAA Platform (RadiusDesk++) (4-6 weeks)

#### Database Schema

##### [NEW] [models/access_profile.py](file:///home/shin/deploy/campus-nms/backend/app/models/access_profile.py)
```python
AccessProfile:
  - name, description
  - bandwidth_up, bandwidth_down (string, e.g., "10M")
  - vlan_id (nullable)
  - queue_type (simple/pcq/sfq)
  - acl_tag (firewall rule reference)
  - priority, enabled

SessionPolicy:
  - name, description
  - max_concurrent_sessions
  - session_duration_seconds
  - idle_timeout_seconds
  - time_restrictions (JSON)

BillingProfile:
  - name, description
  - quota_bytes (nullable for unlimited)
  - validity_days
  - price (future billing)
  - auto_renew
```

##### [NEW] [models/radius_proxy.py](file:///home/shin/deploy/campus-nms/backend/app/models/radius_proxy.py)
```python
RadiusProxy:
  - realm (e.g., @partner.ac.id)
  - target_host, target_port
  - secret (encrypted)
  - failover_host, failover_port
  - enabled, description
```

##### [NEW] [models/policy_rule.py](file:///home/shin/deploy/campus-nms/backend/app/models/policy_rule.py)
```python
PolicyRule:
  - name, description
  - rule_json (JSON Logic format)
  - action_type (set_profile, set_vlan, deny, alert)
  - action_params (JSON)
  - priority (higher = first)
  - enabled
```

#### Services

##### [NEW] [services/policy_engine.py](file:///home/shin/deploy/campus-nms/backend/app/services/policy_engine.py)
```python
def evaluate_policy(context: dict) -> dict:
    """
    Evaluate all enabled policy rules against context.
    Returns: {"profile_id": X, "vlan_id": Y, "actions": [...]}
    """
    # Load rules from DB, sort by priority
    # Evaluate using json-logic library
    # Return first matching rule's action
```

##### [MODIFY] [services/radius_service.py](file:///home/shin/deploy/campus-nms/backend/app/services/radius_service.py)
- Integrate policy engine for authorization
- Generate `radreply` attributes from AccessProfile
- Support CoA bulk operations

#### API Endpoints

##### [NEW] [endpoints/access_profiles.py](file:///home/shin/deploy/campus-nms/backend/app/api/v1/endpoints/access_profiles.py)
```
GET/POST/PUT/DELETE /api/v1/access/profiles
GET                 /api/v1/access/profiles/{id}/users  # Users using this profile
```

##### [NEW] [endpoints/policy_rules.py](file:///home/shin/deploy/campus-nms/backend/app/api/v1/endpoints/policy_rules.py)
```
GET/POST/PUT/DELETE /api/v1/access/policy-rules
POST                /api/v1/access/policy-rules/{id}/test  # Test rule against sample context
```

##### [NEW] [endpoints/radius_sessions.py](file:///home/shin/deploy/campus-nms/backend/app/api/v1/endpoints/radius_sessions.py)
```
GET    /api/v1/radius/sessions              # Active sessions with filters
POST   /api/v1/radius/sessions/disconnect   # Bulk disconnect
POST   /api/v1/radius/sessions/change-profile # Bulk CoA
```

#### FreeRADIUS Configuration

##### [MODIFY] [infrastructure/radius/mods-available/sql](file:///home/shin/deploy/campus-nms/infrastructure/radius/mods-available/sql)
- Add queries to join users → access_profiles → radreply attributes
- Generate RADIUS attributes from profile (Rate-Limit, VLAN, etc.)

##### [NEW] [infrastructure/radius/policy.d/campus_policy](file:///home/shin/deploy/campus-nms/infrastructure/radius/policy.d/campus_policy)
```unlang
# Call CNIAP policy engine via REST API or SQL
# Apply returned attributes (VLAN, profile)
```

##### [NEW] [infrastructure/radius/proxy.conf.template](file:///home/shin/deploy/campus-nms/infrastructure/radius/proxy.conf.template)
- Template generated from `radius_proxies` table
- JobTask to regenerate on proxy changes

---

### Phase 2: Monitoring & NPM (3-4 weeks)

#### Zabbix Integration

##### [NEW] [services/zabbix_service.py](file:///home/shin/deploy/campus-nms/backend/app/services/zabbix_service.py)
```python
async def sync_zabbix_hosts():
    """Sync Zabbix hosts → endpoints table"""

async def get_host_status(host_id) -> dict:
    """Get current status, triggers, graphs"""

async def get_campus_health() -> dict:
    """Aggregate status per building/floor"""
```

##### [NEW] [tasks/zabbix_sync.py](file:///home/shin/deploy/campus-nms/backend/app/tasks/zabbix_sync.py)
```python
@scheduler.task(cron="*/5 * * * *")
async def sync_zabbix_status():
    """Periodic sync of Zabbix host status"""
```

#### Dashboard API

##### [NEW] [endpoints/npm.py](file:///home/shin/deploy/campus-nms/backend/app/api/v1/endpoints/npm.py)
```
GET /api/v1/npm/campus-health           # Overall health metrics
GET /api/v1/npm/building/{id}/status    # Per-building status
GET /api/v1/npm/top-links               # Top N busy links
GET /api/v1/npm/alerts                  # Active alerts with context
```

---

### Phase 3: IPAM + Config Manager (5-6 weeks)

#### IPAM Schema

##### [MODIFY] [models/ipam.py](file:///home/shin/deploy/campus-nms/backend/app/models/ipam.py)
```python
# Add to existing Subnet model:
- parent_subnet_id (self-reference)
- vrf_id (nullable)
- reserved_ranges (JSON array)

IPRange (new):
  - subnet_id
  - start_ip, end_ip
  - purpose (dhcp_pool, infrastructure, reserved, vpn)
  - description
```

#### IPAM Service

##### [NEW] [services/ipam_service.py](file:///home/shin/deploy/campus-nms/backend/app/services/ipam_service.py)
```python
def check_overlap(subnet: IPNetwork, vrf_id: int) -> bool:
    """Check if subnet overlaps with existing in same VRF"""

def allocate_ip(subnet_id: int, purpose: str, device_id: int = None) -> str:
    """Allocate next free IP from subnet"""
    # Exclude: network, broadcast, gateway, reserved ranges
```

#### Config Manager (Go Service)

##### [NEW] [go_services/config_manager/](file:///home/shin/deploy/campus-nms/go_services/config_manager/)
```go
// Go service for config deployment
// Listens to RabbitMQ queue: config.deploy
// Connects via SSH/API to devices
// Applies config, verifies, reports back
```

##### [NEW] [models/config_template.py](file:///home/shin/deploy/campus-nms/backend/app/models/config_template.py)
```python
ConfigTemplate:
  - name, vendor, device_role
  - template_content (Jinja2)
  - variables (JSON schema)
  - version

ConfigDeployment:
  - device_id, template_id
  - deployed_at, deployed_by
  - status (pending/running/success/failed)
  - config_diff, error_message
```

---

### Phase 4: NetFlow & Analytics (4-5 weeks)

#### Rust NetFlow Collector

##### [NEW] [rust_engine/src/netflow/](file:///home/shin/deploy/campus-nms/rust_engine/src/netflow/)
```rust
// UDP listener for NetFlow/IPFIX/sFlow
// Parse protocols: NetFlow v5, v9, IPFIX, sFlow
// Normalize to common schema
// Write to TimescaleDB flow_records hypertable
```

#### TimescaleDB Schema

##### [NEW] Migration: create_flow_records_hypertable
```sql
CREATE TABLE flow_records (
  timestamp TIMESTAMPTZ NOT NULL,
  src_ip INET,
  dst_ip INET,
  src_port INT,
  dst_port INT,
  protocol SMALLINT,
  bytes BIGINT,
  packets INT,
  input_if INT,
  output_if INT,
  nas_id INT,
  exporter_ip INET
);

SELECT create_hypertable('flow_records', 'timestamp');
CREATE INDEX ON flow_records (src_ip, timestamp DESC);
CREATE INDEX ON flow_records (dst_ip, timestamp DESC);
```

#### Analytics Service

##### [NEW] [services/netflow_service.py](file:///home/shin/deploy/campus-nms/backend/app/services/netflow_service.py)
```python
async def get_top_talkers(time_range: str, limit: int) -> list:
    """Query flow_records, aggregate by src_ip"""

async def get_protocol_breakdown(time_range: str) -> dict:
    """Group by protocol, sum bytes"""

async def detect_anomalies():
    """Use Polars + scikit-learn for outlier detection"""
```

---

### Phase 5: Hotspot & Advanced AAA (6-8 weeks)

See [hotspot_complete_spec.md](file:///home/shin/.gemini/antigravity/brain/836d1392-fa39-47af-8599-b8cb7bbaf523/hotspot_complete_spec.md) for full specification.

#### Portal Service (Separate Node)

##### [NEW] [hotspot_portal/](file:///home/shin/deploy/campus-nms/hotspot_portal/)
```
PHP or Node.js service:
- Google OAuth flow
- Captive portal UI
- Calls CNIAP internal API
- Security hardened (CSP, HSTS, input validation)
```

#### Hotspot Schema

##### [NEW] [models/access_session.py](file:///home/shin/deploy/campus-nms/backend/app/models/access_session.py)
```python
AccessSession:
  - user_id, device_id, nas_id
  - login_at, logout_at
  - login_method (google, mac, voucher, 802.1x)
  - ip_address, mac_address
  - ssid, bytes_in, bytes_out
  - session_duration, risk_score

MACAuthCache:
  - mac_address (unique, indexed)
  - user_id, profile_id, ssid
  - expires_at
  - trust_level (standard/low)
  - locally_administered (bool)

AuthEvent:
  - user_id, provider (google/local)
  - event_type (login_success/failed)
  - ip_address, user_agent
  - device_mac, nas_id, timestamp
  - risk_score
```

#### Risk Scoring Service

##### [NEW] [services/risk_service.py](file:///home/shin/deploy/campus-nms/backend/app/services/risk_service.py)
```python
def calculate_risk_score(user_id: int, event: dict) -> int:
    """
    Calculate risk based on:
    - IP geolocation change
    - New device frequency
    - Failed login attempts
    - MAC randomization usage
    - Traffic patterns

    Returns: 0-100
    """
```

#### FreeRADIUS MAC Auth

##### [NEW] [infrastructure/radius/sites-available/mac-auth](file:///home/shin/deploy/campus-nms/infrastructure/radius/sites-available/mac-auth)
```unlang
authorize {
    # Check mac_auth_cache table
    if ("%{sql:SELECT user_id FROM mac_auth_cache
                WHERE mac = '%{Calling-Station-Id}'
                  AND ssid = '%{Called-Station-Id}'
                  AND expires_at > NOW()}") {

        update control {
            Auth-Type := Accept
        }

        # Load profile attributes from SQL
        update reply {
            Mikrotik-Rate-Limit := "%{sql:...}"
            # ... other attributes
        }
    }
}
```

---

### Phase 6: Polish & Documentation (2-3 weeks)

#### Documentation

##### [NEW] [docs/API.md](file:///home/shin/deploy/campus-nms/docs/API.md)
- Complete API reference (auto-generated from OpenAPI)

##### [NEW] [docs/Deployment.md](file:///home/shin/deploy/campus-nms/docs/Deployment.md)
- Docker Compose deployment
- Kubernetes manifests
- Production checklist

##### [NEW] [docs/Admin-Guide.md](file:///home/shin/deploy/campus-nms/docs/Admin-Guide.md)
- User management workflows
- Troubleshooting common issues
- Backup & restore procedures

##### [NEW] [docs/User-Manual.md](file:///home/shin/deploy/campus-nms/docs/User-Manual.md)
- Self-service portal guide
- Hotspot login instructions
- Device registration

---

## Verification Plan

### Phase 0: Hardening
**Automated Tests**:
```bash
cd backend
pytest tests/api/test_api_keys.py -v
pytest tests/core/test_encryption.py -v
```

**Manual Verification**:
1. Enable MFA for SUPERADMIN role
2. Login as admin → verify MFA prompt appears
3. Generate API key → verify can access API with `X-API-Key` header
4. Check `/metrics` endpoint → verify Prometheus format

### Phase 1: AAA Platform
**Automated Tests**:
```bash
pytest tests/services/test_policy_engine.py -v
pytest tests/api/test_access_profiles.py -v
pytest tests/api/test_radius_sessions.py -v
```

**FreeRADIUS Test**:
```bash
# From radius container
echo "User-Name = testuser, Calling-Station-Id = aa:bb:cc:dd:ee:ff" | radclient localhost:1812 auth testing123

# Expected: Access-Accept with Mikrotik-Rate-Limit attribute
```

**Manual Verification**:
1. Create AccessProfile "Student_10M" (10Mbps up/down, VLAN 20)
2. Assign to test user
3. Login via captive portal → verify speed limit applied
4. Check active sessions UI → disconnect → verify session ends

### Phase 2: NPM
**Automated Tests**:
```bash
pytest tests/services/test_zabbix_service.py -v
pytest tests/api/test_npm.py -v
```

**Manual Verification**:
1. Open Dashboard → Campus Health view
2. Verify per-building status shows (must have Zabbix configured)
3. Click "Top Links" → verify shows busiest interfaces
4. Trigger alert in Zabbix → verify shows in NPM dashboard

### Phase 3: IPAM
**Automated Tests**:
```bash
pytest tests/services/test_ipam_service.py::test_overlap_detection -v
pytest tests/services/test_ipam_service.py::test_allocate_ip -v
pytest tests/api/test_ipam.py -v
```

**Manual Verification**:
1. Create subnet 10.1.0.0/24 in VRF "campus"
2. Try create overlapping 10.1.0.0/25 → verify error
3. Allocate IP for device → verify next free IP assigned
4. Check IPAM utilization dashboard → verify % shown

**Config Manager**:
1. Create template for Mikrotik AP
2. Deploy to test device
3. Verify config applied (SSH to device, check)
4. Modify config manually → run compliance check → verify drift detected

### Phase 4: NetFlow
**Automated Tests**:
```bash
cargo test netflow_parser  # Rust tests
pytest tests/services/test_netflow_service.py -v
```

**Manual Verification**:
1. Configure Mikrotik to export NetFlow to CNIAP
2. Generate traffic (download large file)
3. Check NetFlow dashboard → verify traffic appears in top talkers
4. Run anomaly detection job → check logs for outliers

### Phase 5: Hotspot
**Automated Tests**:
```bash
pytest tests/api/test_hotspot.py -v
pytest tests/services/test_risk_service.py -v
```

**FreeRADIUS MAC Auth Test**:
```bash
# Simulate MAC auth
echo "User-Name = aa:bb:cc:dd:ee:ff, Calling-Station-Id = aa:bb:cc:dd:ee:ff, Called-Station-Id = Politala-Hotspot" | radclient localhost:1812 auth testing123

# If in cache: Access-Accept
# If not: Reject (user gets captive portal)
```

**Manual Verification (requires real WiFi setup)**:
1. Join SSID "Politala-Hotspot"
2. Get redirected to captive portal
3. Login with Google account (@politala.ac.id)
4. Verify internet access granted
5. Disconnect WiFi → rejoin → verify auto-login (no portal)
6. Check self-service portal:
   - View registered devices
   - Download usage report
   - Disconnect active session

**Risk Scoring Test**:
1. Login from IP in Indonesia → score low
2. Simulate login from foreign IP (VPN) → score high → verify restricted
3. Multiple failed logins → score increases → verify alert

### Phase 6: Documentation
**Manual Review**:
- API docs cover all endpoints
- Deployment guide has complete steps (can deploy to fresh server)
- Admin guide covers common tasks
- User manual clear for non-technical users

---

## Migration Strategy

### From Mikrotik User Manager
1. **Export**: Use UM export feature → CSV of users
2. **Transform**: Script to map UM fields → CNIAP schema
3. **Import**: Bulk import via API
4. **Test**: Pilot group (10 users) test authentication
5. **Cutover**: Update Mikrotik RADIUS server config
6. **Verify**: Monitor auth success rate for 24h
7. **Decommission**: Disable UM after 1 week stable

### From daloRADIUS
1. **Database Export**: `mysqldump` radcheck, radreply, radacct
2. **Transform**: Map to CNIAP access_profiles
3. **Import**: SQL script to insert into CNIAP DB
4. **FreeRADIUS Config**: Update to use CNIAP DB
5. **Verify**: Test auth before decommissioning daloRADIUS

---

## Rollback Plan

**Per Phase**:
- Keep DB backups before each migration
- Deploy to staging first, test 1 week
- Canary deployment: 10% users first
- Monitoring: Alert on auth failure rate > 5%
- Rollback: Revert DB migration + redeploy previous version

**Critical Rollback Triggers**:
- Auth failure rate > 10%
- API response time p95 > 2s (degradation)
- Database connection pool exhaustion
- Redis cache unavailable causing cascading failures

---

## Timeline Summary

| Phase | Duration | Dependencies | Deliverable |
|-------|----------|--------------|-------------|
| 0: Hardening | 2-3 weeks | None | Production-ready foundation |
| 1: AAA Platform | 4-6 weeks | Phase 0 | RadiusDesk++ feature parity |
| 2: NPM | 3-4 weeks | Zabbix running | Network monitoring dashboard |
| 3: IPAM + Config | 5-6 weeks | Phase 1 | IP management + automation |
| 4: NetFlow | 4-5 weeks | Rust engine, Timescale | Traffic analytics |
| 5: Hotspot | 6-8 weeks | All above | Production hotspot system |
| 6: Polish | 2-3 weeks | All above | Complete documentation |
| **Total** | **26-35 weeks** | | **Full CNIAP Platform** |

---

*Implementation Plan Version: 1.0*
*Last Updated: 2025-12-09*
