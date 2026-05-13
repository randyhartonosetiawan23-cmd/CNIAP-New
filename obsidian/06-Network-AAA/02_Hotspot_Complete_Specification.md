# CNIAP Hotspot - Complete Feature Specification

## 1. Authentication Methods (All Options)

### 1.1. Google OAuth (Primary for Campus)
- **Scope**: `openid email profile`
- **Supported**: @politala.ac.id, @mhs.politala.ac.id, external Gmail
- **Flow**: Portal → Google → CNIAP API → FreeRADIUS → Accept
- **Session**: Auto-create MAC cache for re-login

### 1.2. MAC Authentication
- **Auto-login**: Based on `mac_auth_cache` table
- **TTL**: Role-based (staff 30d, student 7d, guest 1d)
- **MAC Random**: Supported with lower trust level
- **FreeRADIUS**: `unlang` checks cache before captive redirect

### 1.3. Local Username/Password
- **Use case**: Non-Google accounts, temporary access
- **Storage**: bcrypt hashed in `users` table
- **Portal**: Standard login form → CNIAP → RADIUS

### 1.4. Voucher-based
- **Generation**: Batch vouchers for events/seminars
- **Attributes**: Code, duration, quota, max devices
- **Redemption**: Portal form → validate → create session

### 1.5. 802.1X (Secure SSID)
- **Methods**: PEAP-MSCHAPv2, EAP-TLS
- **Certificate**: Campus CA or ACME
- **No MAC random**: Best practice for secure SSID
- **Roaming**: 802.11r/k/v enabled

## 2. Captive Portal Features

### 2.1. Portal Architecture
```
User → Mikrotik Hotspot → Redirect → hotspot.politala.ac.id
Portal validates → CNIAP API → Register session → Mikrotik accept
```

### 2.2. Security Hardening
- **Headers**: CSP, HSTS, X-Frame-Options, X-Content-Type-Options
- **Input Validation**: MAC (FILTER_VALIDATE_MAC), IP, sanitize URLs
- **CSRF**: State token + session validation
- **Rate Limit**: 10 req/min per MAC

### 2.3. Cookie-based Auto-login
- **Mikrotik Feature**: `http-cookie` mode
- **Flow**: First login → Mikrotik sets cookie → Next time auto-accept
- **TTL**: Configurable (7-30 days)
- **Security**: Secure, HttpOnly, SameSite=Lax

### 2.4. Multi-language Support
- Indonesian, English
- Detection: Browser `Accept-Language` header

### 2.5. Terms of Service
- Mandatory checkbox before login
- Logged acceptance with timestamp
- Per-user ToS version tracking

## 3. Profile & Policy Management

### 3.1. Access Profiles
```python
AccessProfile:
  - bandwidth_up/down (e.g., "10M/10M")
  - vlan_id
  - queue_type (simple, pcq, sfq)
  - firewall_acl_tag
  - session_timeout
  - idle_timeout
```

### 3.2. Dynamic Policy Engine
```python
# Example rule
IF user.group == "mahasiswa" AND location.building == "GKT"
   AND time.hour IN [8..18]
THEN profile = "STD_10Mbps", vlan = 20

IF device.type == "CCTV" OR device.mac IN server_list
THEN profile = "INFRA_UNLIMITED", vlan = 99
```

### 3.3. Bandwidth Management
- **Mikrotik**: `Mikrotik-Rate-Limit` attribute
- **Cisco**: `Filter-Id` referencing QoS policy
- **Per-user**: Based on group/role
- **Burst**: Configurable burst rates

### 3.4. VLAN Assignment
- **Dynamic VLAN**: `Tunnel-Type`, `Tunnel-Private-Group-Id`
- **Use cases**:
  - Student: VLAN 20
  - Staff: VLAN 10
  - Guest: VLAN 30
  - IoT/CCTV: VLAN 99

## 4. Session Management

### 4.1. Session Tracking
```python
access_sessions:
  - user_id, device_id, nas_id
  - login_at, logout_at
  - login_method (google, mac, voucher, 802.1x)
  - ip_address, mac_address
  - bytes_in, bytes_out
  - session_duration
```

### 4.2. Session Limits
- **Concurrent**: Max N devices per user
- **Duration**: Auto-disconnect after X hours
- **Idle timeout**: Disconnect if no traffic for Y minutes

### 4.3. Change of Authorization (CoA)
- **RFC 5176** support
- **Actions**:
  - Disconnect session
  - Change bandwidth (update Mikrotik-Rate-Limit)
  - Change VLAN
  - Send message to user
- **UI**: Bulk CoA for selected sessions

### 4.4. Accounting Data
- **Source**: RadAcct (RADIUS accounting)
- **Storage**: TimescaleDB for scalability
- **Metrics**: Bytes, packets, session time
- **Retention**: 12 months minimum

## 5. MAC Address Handling

### 5.1. MAC Randomization Detection
```python
def is_locally_administered(mac: str) -> bool:
    # Second character, convert to binary, check bit 2
    second_char = mac.split(':')[0][1]
    return bool(int(second_char, 16) & 0x02)
```

### 5.2. Trust Levels
- **Standard**: Real MAC, long TTL cache (14-30 days)
- **Low**: Random MAC, short TTL (1-3 days)
- **Device binding**: Allow users to register trusted MACs

### 5.3. MAC Auth Cache
```python
mac_auth_cache:
  - mac_address (indexed)
  - user_id
  - profile_id
  - ssid
  - expires_at
  - trust_level (standard/low)
  - locally_administered (bool)
```

### 5.4. Device Management
- **User portal**: View registered devices
- **Actions**: Add, remove, rename devices
- **Limit**: Max 5 devices per user (configurable)

## 6. Risk & Security Monitoring

### 6.1. Account Risk Scoring
```python
Risk factors:
- New IP from foreign country: +40
- Too many new devices per day: +20
- Repeated login failures: +20
- MAC random on secure SSID: +10
- Unusual traffic pattern: +15

Actions:
- Score 70-89: Restrict profile, require re-auth
- Score 90+: Suspend auto-login, manual review
```

### 6.2. Audit Events
```python
auth_events:
  - user_id, provider (google/local)
  - event_type (login_success/failed)
  - ip_address, user_agent
  - device_mac, nas_id
  - location_geo (optional)
  - risk_score
  - timestamp
```

### 6.3. Anomaly Detection
- **Impossible travel**: Login from 2 distant locations in short time
- **Traffic spike**: Sudden 10x increase in bandwidth
- **Port scan**: Unusual port access patterns
- **Alert**: Email + dashboard notification

## 7. User Portal (Self-Service)

### 7.1. Dashboard
- Active sessions (with disconnect button)
- Remaining quota (if quota-based)
- Bandwidth usage (last 7/30 days)
- Login history (last 30 days)

### 7.2. Device Management
- List registered MACs with nicknames
- Add new device (MAC input)
- Remove device (revoke cache)
- Trust level indicator

### 7.3. Reports
- Daily/weekly/monthly usage
- Per-device breakdown
- Export PDF/CSV

### 7.4. Settings
- Change password (local accounts)
- Update notification preferences
- Download usage certificate

## 8. Admin Features

### 8.1. User Management
- CRUD users, groups, roles
- Bulk import from CSV
- Sync with LDAP/Active Directory (future)

### 8.2. Profile Management
- Create/edit access profiles
- Assign to users/groups
- Copy/clone profiles

### 8.3. Session Monitoring
- Real-time session list
- Filters: user, NAS, VLAN, building, SSID
- Bulk actions: disconnect, change profile

### 8.4. Policy Editor
- Visual policy rule builder
- JSON Logic syntax for advanced users
- Test policy against sample context

### 8.5. Reports & Analytics
- Top users by bandwidth
- Device statistics (vendor, OS, type)
- Login patterns (time of day, day of week)
- Failed login analysis

## 9. NAS Integration

### 9.1. Supported NAS Types
- **Mikrotik**: Hotspot, Wireless, PPPoE
- **Cisco**: WLC, ASA
- **Ruijie**: AC controller
- **UniFi**: Controller API
- **Aruba**: Controller

### 9.2. NAS Configuration
```python
nas:
  - name, ip_address, type
  - radius_secret
  - coa_port (default 3799)
  - description, location
  - enabled, monitored_by_zabbix
```

### 9.3. Vendor-Specific Attributes
- Mikrotik: Rate-Limit, Address-List, Advertise-URL
- Cisco: Filter-Id, ACL-Name
- VLAN: Standard Tunnel attributes

## 10. Integration Points

### 10.1. Google Workspace
- OAuth 2.0 for authentication
- Optional: Sync user metadata (dept, title)
- Optional: Check account status (suspended?)

### 10.2. IPAM
- Assign IP from pool
- Track IP usage per session
- Detect rogue IPs (not in IPAM)

### 10.3. Zabbix
- Monitor NAS health
- Alert on RADIUS service down
- Track authentication rate

### 10.4. Billing (Future)
- Payment gateway (Midtrans, Xendit)
- Voucher sales
- Usage-based billing

## 11. Compliance & Standards

### 11.1. OWASP ASVS
- V2: Authentication (OAuth, MFA)
- V3: Session (timeout, secure cookies)
- V5: Input validation (MAC, IP, URL)
- V9: API security (rate limit, HMAC)
- V10: Logging (auth events, audit trail)

### 11.2. Zero Trust
- Never trust, always verify
- Device/user context in every decision
- Least privilege (minimal profile by default)
- Continuous monitoring (risk scoring)

### 11.3. GDPR/Privacy (if applicable)
- User data minimization
- Right to delete account
- Data export capability
- Consent tracking (ToS acceptance)

## 12. Deployment Modes

### 12.1. Single-Campus
- One CNIAP instance
- Multiple NAS (APs, switches)
- Centralized RADIUS

### 12.2. Multi-Campus (Future)
- Tenant isolation (`tenant_id`)
- RADIUS proxy between campuses
- Central reporting, distributed enforcement

### 12.3. High Availability
- Load-balanced FastAPI (N replicas)
- FreeRADIUS cluster (active-active)
- PostgreSQL replica for read scaling
- Redis Sentinel for cache HA

## 13. Migration Path

### From Mikrotik User Manager:
1. Export users → CSV
2. Import to CNIAP
3. Configure Mikrotik to use CNIAP RADIUS
4. Test with pilot group
5. Cutover DNS/redirect to new portal

### From daloRADIUS:
1. Migrate radcheck/radreply → CNIAP profiles
2. Migrate radacct → TimescaleDB
3. Update FreeRADIUS to use CNIAP DB
4. Decommission daloRADIUS

## 14. Performance Targets

- **Auth requests**: < 50ms p95
- **Portal load**: < 1s
- **Concurrent users**: 10,000+
- **RADIUS TPS**: 1,000+ req/sec
- **Uptime**: 99.9%

---

---

*Document Version: v1.0.0-RC1 (Enterprise Hardened)*
*Last Updated: 2026-05-13*
*Audit Status: Pass (May 2026)*
