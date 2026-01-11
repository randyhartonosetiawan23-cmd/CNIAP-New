# 📡 FreeRADIUS Complete Feature List

## 1. Feature Overview by Category

### Status Legend
- ✅ **Implemented** - Ready to use
- 🔴 **TODO** - Needs implementation
- 🟡 **Partial** - Basic implementation exists
- 📋 **Future** - Planned for later phase
- ⏸️ **Not Needed** - Not required for our use case

### Priority Legend
- 🔴 **HIGH** - Critical for operation
- 🟡 **MEDIUM** - Important but not blocking
- 🟢 **LOW** - Nice to have

---

## 2. Authentication Features

| Feature | Description | Status | Priority | Handler |
|---------|-------------|--------|----------|---------|
| **PAP** | Password Auth (cleartext) | ✅ Implemented | 🔴 HIGH | FreeRADIUS |
| **CHAP** | Challenge-Handshake Auth | ✅ Implemented | 🟡 MEDIUM | FreeRADIUS |
| **MS-CHAPv2** | Microsoft CHAP | ✅ Implemented | 🟡 MEDIUM | FreeRADIUS |
| **EAP-TLS** | Certificate-based 802.1X | 🔴 TODO | 🟢 LOW | FreeRADIUS |
| **EAP-PEAP** | Protected EAP | 🔴 TODO | 🟢 LOW | FreeRADIUS |
| **EAP-TTLS** | Tunneled TLS | 📋 Future | 🟢 LOW | FreeRADIUS |
| **MAC Authentication** | Auth by MAC address | ✅ Implemented | 🔴 HIGH | FreeRADIUS + Redis |
| **Google OAuth** | OAuth2 for portal | ✅ Implemented | 🔴 HIGH | FastAPI |
| **Voucher Auth** | One-time codes | 🟡 Partial | 🔴 HIGH | FastAPI |
| **Simultaneous-Use** | Limit concurrent logins | ✅ Implemented | 🟡 MEDIUM | FreeRADIUS |
| **Password Expiry** | Force password change | 🔴 TODO | 🟢 LOW | FastAPI |

---

## 3. Authorization Features

| Feature | Description | Status | Priority | Handler |
|---------|-------------|--------|----------|---------|
| **Group-based Policies** | Apply attributes by group | ✅ Implemented | 🔴 HIGH | FreeRADIUS SQL |
| **User-specific Attributes** | Per-user overrides | ✅ Implemented | 🔴 HIGH | FreeRADIUS SQL |
| **VLAN Assignment** | Dynamic VLAN by group | ✅ Implemented | 🔴 HIGH | FreeRADIUS |
| **Rate Limiting** | Mikrotik-Rate-Limit | ✅ Implemented | 🔴 HIGH | FreeRADIUS |
| **Session Timeout** | Auto-disconnect time | ✅ Implemented | 🔴 HIGH | FreeRADIUS |
| **Idle Timeout** | Disconnect on inactivity | ✅ Implemented | 🟡 MEDIUM | FreeRADIUS |
| **Time-based Access** | Allow only certain hours | 🔴 TODO | 🟡 MEDIUM | FreeRADIUS unlang |
| **Data Quota** | Byte limit per session | 🔴 TODO | 🟡 MEDIUM | FreeRADIUS counter |
| **Time Quota** | Time limit per day/week | 🔴 TODO | 🟡 MEDIUM | FreeRADIUS counter |
| **Realm-based Routing** | Route by @domain | 📋 Future | 🟢 LOW | FreeRADIUS proxy |
| **NAS-specific Policies** | Different policies per NAS | 🔴 TODO | 🟡 MEDIUM | FreeRADIUS unlang |

---

## 4. Accounting Features

| Feature | Description | Status | Priority | Handler |
|---------|-------------|--------|----------|---------|
| **Accounting Start/Stop** | Session tracking | ✅ Implemented | 🔴 HIGH | FreeRADIUS → DB |
| **Interim Updates** | Periodic usage updates | ✅ Implemented | 🔴 HIGH | FreeRADIUS → DB |
| **Byte Counters** | Upload/download tracking | ✅ Implemented | 🔴 HIGH | FreeRADIUS → DB |
| **Session Duration** | Time tracking | ✅ Implemented | 🔴 HIGH | FreeRADIUS → DB |
| **Unique Session ID** | acctuniqueid generation | ✅ Implemented | 🔴 HIGH | FreeRADIUS |
| **Duplicate Detection** | Ignore duplicate packets | ✅ Implemented | 🟡 MEDIUM | FreeRADIUS |
| **Historical Reports** | Usage reports | 🟡 Partial | 🟡 MEDIUM | FastAPI |
| **Real-time Stats** | Live session data | 🔴 TODO | 🟡 MEDIUM | FastAPI + Redis |

---

## 5. CoA (Change of Authorization) Features

| Feature | Description | Status | Priority | Handler |
|---------|-------------|--------|----------|---------|
| **Disconnect-Request** | Terminate session | 🟡 Partial | 🔴 HIGH | Go Engine |
| **CoA-Request** | Modify session attrs | 📋 Future | 🟡 MEDIUM | Go Engine |
| **Mass Disconnect** | Bulk session termination | 📋 Future | 🟡 MEDIUM | Go Engine |
| **Bandwidth Change** | Live rate limit change | 📋 Future | 🟢 LOW | Go Engine |
| **VLAN Reassignment** | Move user to different VLAN | 📋 Future | 🟢 LOW | Go Engine |

---

## 6. Advanced Features

| Feature | Description | Status | Priority | Handler |
|---------|-------------|--------|----------|---------|
| **SQL Failover** | Auto-switch to backup DB | 📋 Future | 🟢 LOW | FreeRADIUS SQL |
| **Load Balancing** | Multiple RADIUS instances | 📋 Future | 🟢 LOW | HAProxy |
| **Proxy/Federation** | Forward requests to remote | 📋 Future | 🟢 LOW | FreeRADIUS |
| **Dynamic Clients** | Auto-add NAS from DB | 🔴 TODO | 🟡 MEDIUM | FreeRADIUS |
| **TLS for RADSEC** | Encrypted RADIUS | 📋 Future | 🟢 LOW | FreeRADIUS |
| **REST Module** | Call REST API on auth | 🔴 TODO | 🟡 MEDIUM | FreeRADIUS |
| **Redis Module** | Native Redis support | ✅ Implemented | 🔴 HIGH | FreeRADIUS |
| **Python Module** | Custom Python logic | ⏸️ Not Needed | - | - |

---

## 7. Vendor-Specific Features (Mikrotik Focus)

| Feature | Attribute | Status | Priority |
|---------|-----------|--------|----------|
| **Rate Limit** | Mikrotik-Rate-Limit | ✅ Implemented | 🔴 HIGH |
| **Address List** | Mikrotik-Address-List | 🔴 TODO | 🟡 MEDIUM |
| **User Group** | Mikrotik-Group | 🔴 TODO | 🟡 MEDIUM |
| **Download Limit** | Mikrotik-Recv-Limit | 🔴 TODO | 🟡 MEDIUM |
| **Upload Limit** | Mikrotik-Xmit-Limit | 🔴 TODO | 🟡 MEDIUM |
| **Wireless Protocol** | Mikrotik-Wireless-* | 📋 Future | 🟢 LOW |
| **Delegated IPv6** | Mikrotik-Delegated-IPv6* | 📋 Future | 🟢 LOW |

---

## 8. Security Features

| Feature | Description | Status | Priority | Handler |
|---------|-------------|--------|----------|---------|
| **Shared Secret** | Per-NAS secret | ✅ Implemented | 🔴 HIGH | FreeRADIUS |
| **Message Authenticator** | Packet integrity | ✅ Implemented | 🔴 HIGH | FreeRADIUS |
| **Rate Limiting** | Brute force protection | 🔴 TODO | 🔴 HIGH | FreeRADIUS + iptables |
| **IP Whitelist** | Only allow known NAS | ✅ Implemented | 🔴 HIGH | FreeRADIUS |
| **Audit Logging** | All auth attempts logged | ✅ Implemented | 🔴 HIGH | auth_events table |
| **Failed Attempt Tracking** | Count failures per user | 🔴 TODO | 🟡 MEDIUM | FastAPI |
| **Account Lockout** | Block after N failures | 🔴 TODO | 🟡 MEDIUM | FastAPI |

---

## 9. Implementation Roadmap

### Phase 1: Core (Current)
- ✅ Basic auth/authz/accounting
- ✅ MAC caching via Redis
- ✅ Group-based policies
- ✅ Mikrotik rate limit

### Phase 2: Enhanced (Next)
- 🔴 Time/data quotas
- 🔴 Dynamic NAS from DB
- 🔴 REST module for custom logic
- 🔴 Account lockout

### Phase 3: Advanced (Future)
- 📋 EAP-TLS/PEAP for 802.1X
- 📋 CoA for live session changes
- 📋 Proxy/federation
- 📋 Load balancing

---

_See also: [RADIUS-MODULE.md](../03-MODULES/RADIUS-MODULE.md) for integration details_
