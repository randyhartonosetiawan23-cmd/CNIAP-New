# 📋 CNIAP - Complete Feature Catalog

## Project Information

| Aspect | Value |
|--------|-------|
| **Full Name** | Campus Network Intelligence & Access Platform |
| **Acronym** | CNIAP |
| **Version** | 2.6.2 |
| **Architecture** | Polyglot Enterprise (FastAPI + Go + Rust) |
| **Last Updated** | 2025-12-18 |

---

## Feature Status & Priority Legend

| Symbol | Status | Description |
|--------|--------|-------------|
| ✅ | Implemented | Ready to use in production |
| 🟡 | Partial | Basic implementation exists, needs polish |
| 🔴 | TODO | Planned, code not yet written |
| 📋 | Future | Out of scope for current version |

| Priority | Implementation Order |
|----------|---------------------|
| 🔴 HIGH | Phase 1-2 (Critical Core) |
| 🟡 MED | Phase 3-4 (Important Features) |
| 🟢 LOW | Phase 5+ (Enhancements) |

---

## Engine Assignment Matrix

> [!IMPORTANT]
> **Arsitektur Hybrid Polyglot** - Fitur didistribusikan berdasarkan karakteristik workload:

| Engine | Role | Performance | Responsibility |
|--------|------|-------------|----------------|
| 🐍 **FastAPI** | Control Plane | 13K req/s | CRUD, Auth, Business Logic, ML Inference |
| 🔵 **Go Engine** | Network Plane | <100ms latency | CoA (Disconnect), SNMP, Zabbix Sync |
| 🦀 **Rust Engine** | Data Plane | 100K+ flows/s | NetFlow Ingestion, Aggregation, Caching |

---

# 🐍 PART 1: FastAPI Domain (Control Plane)

> **Location:** `backend/app/domains/`
> **Role:** Main application logic, API serving, database management.

## 1. 🔐 Authentication & Identity

### 1.1 Authentication Methods (🐍 FastAPI)

**🔴 HIGH Priority:**
| Feature | Status | Location (Path) | Function Description |
|---------|--------|-----------------|----------------------|
| Google OAuth SSO | ✅ | `app/core/security/oauth.py` | Authenticate users via Google Workspace OIDC (Limit to @mhs.politala.ac.id). |
| Username/Password (PAP) | ✅ | `app/domains/auth/services/auth_service.py` | Standard PAP authentication against internal DB table `users`. |
| MAC Auto-login | ✅ | `app/domains/auth/services/radius_service.py` | Bypass login for known MACs cached in Redis (`auth:mac:{address}`). |
| Voucher Authentication | ✅ | `app/domains/billing/services/voucher_service.py` | Login using 12-digit alphanumeric codes (Hotspot style). |

**🟡 MEDIUM Priority:**
| Feature | Status | Location (Path) | Function Description |
|---------|--------|-----------------|----------------------|
| CHAP Authentication | ✅ | `radius-config/mods-enabled/eap` | Challenge-handshake protocol handled by FreeRADIUS. |
| MS-CHAPv2 | ✅ | `radius-config/mods-enabled/eap` | Microsoft CHAP v2 protocol support. |
| LDAP/Active Directory | 📋 | `app/core/security/ldap.py` | Sync users with Active Directory (Future). |

**🟢 LOW Priority:**
| Feature | Status | Location (Path) | Function Description |
|---------|--------|-----------------|----------------------|
| Microsoft OAuth (Azure AD) | 📋 | `app/core/security/oauth_azure.py` | Office 365 integration. |
| EAP-TLS (802.1X) | ✅ | `radius-config/sites-enabled/default` | Certificate-based auth for secure WiFi. |
| EAP-PEAP | ✅ | `radius-config/sites-enabled/default` | Enterprise WiFi authentication. |
| SAML SSO | ✅ | `app/core/security/saml.py` | Enterprise SSO integration. |

### 1.2 Access Control (🐍 FastAPI)

**🔴 HIGH Priority:**
| Feature | Status | Location (Path) | Function Description |
|---------|--------|-----------------|----------------------|
| Simultaneous-Use Limit | ✅ | `app/domains/qos/services/session_service.py` | Enforce max concurrent sessions (Simultaneous-Use=1) via Redis lock. |
| Session Timeout | ✅ | `app/domains/qos/models/qos_policy.py` | Force disconnect after X minutes (Attribute: `Session-Timeout`). |
| Idle Timeout | ✅ | `app/domains/qos/models/qos_policy.py` | Disconnect inactive users (Attribute: `Idle-Timeout`). |

**🟡 MEDIUM Priority:**
| Feature | Status | Location (Path) | Function Description |
|---------|--------|-----------------|----------------------|
| Account Lockout | ✅ | `app/core/security/lockout.py` | Block IP/User after 5 failed attempts for 15 minutes. |
| Time-based Access | ✅ | `app/domains/policy/services/time_policy.py` | Restrict login to specific hours (e.g., 07:00-16:00). |
| IP/MAC Blacklist | ✅ | `app/domains/userman/models/user.py` | Reject specific MAC/IP addresses at RADIUS level. |
| Guest Registration | ✅ | `app/api/public/portal.py` | Self-registration loop for guests via portal. |

**🟢 LOW Priority:**
| Feature | Status | Location (Path) | Function Description |
|---------|--------|-----------------|----------------------|
| Password Expiry | ✅ | `app/domains/auth/models/password_policy.py` | Enforce password rotation every X days. |

---

## 2. 👥 User Management (🐍 FastAPI)

### 2.1 User Operations

**🔴 HIGH Priority:**
| Feature | Status | Location (Path) | Function Description |
|---------|--------|-----------------|----------------------|
| User CRUD | ✅ | `app/api/v1/endpoints/users.py` | Create, read, update, delete users via API. |
| User Search & Filter | ✅ | `app/domains/userman/services/user_service.py` | Full-text search on username/email/name. |
| User Groups | ✅ | `app/domains/userman/models/group.py` | Group users (Mahasiswa, Dosen, Staff) for policy assignment. |
| RBAC | ✅ | `app/core/permissions.py` | Role enforcement (SuperAdmin, Admin, Operator). |
| Group Policies | ✅ | `app/domains/policy/services/policy_service.py` | Apply bandwidth/VLAN settings per group. |

**🟡 MEDIUM Priority:**
| Feature | Status | Location (Path) | Function Description |
|---------|--------|-----------------|----------------------|
| Bulk Import (CSV/Excel) | ✅ | `app/domains/common/services/import_service.py` | Parse uploaded CSV to create users in batch. |
| Bulk Export | ✅ | `app/domains/common/services/export_service.py` | Stream user data to CSV/Excel download. |
| Password Reset | ✅ | `app/api/public/portal.py` | Self-service reset flow for Hotspot users. |
| Device Management | ✅ | `app/domains/userman/models/device.py` | View and unlink user's registered MAC addresses. |
| Department/Faculty Mapping | ✅ | `app/domains/academic/models/department.py` | Map users to organizational structure. |

**🟢 LOW Priority:**
| Feature | Status | Location (Path) | Function Description |
|---------|--------|-----------------|----------------------|
| User Profile Extended | ✅ | `app/domains/userman/models/profile.py` | Store address, phone, and extra metadata. |
| Avatar/Photo | ✅ | `app/core/storage/minio.py` | Upload and serve profile pictures. |
| Usage History | ✅ | `app/domains/analytics/services/history_service.py` | User-facing view of data consumption. |
| Profile Update | ✅ | `app/api/v1/endpoints/profile.py` | Allow users to self-edit valid fields. |
| Hierarchical Groups | ✅ | `app/domains/userman/models/group.py` | Parent/child group inheritance logic. |
| Profile Page | ✅ | `frontend/app/profile/page.tsx` | User self-service settings. |

---

## 3. 📡 RADIUS & Session Management

### 3.1 NAS/Device Management (🐍 FastAPI)

**🔴 HIGH Priority:**
| Feature | Status | Location (Path) | Function Description |
|---------|--------|-----------------|----------------------|
| NAS CRUD | ✅ | `app/domains/radius/services/nas_service.py` | Register routers/APs (IP, Secret, Type). |
| Group Policies | ✅ | `app/domains/radius/services/policy_service.py` | RADIUS attributes applied to groups of NAS. |
| User Policies | ✅ | `app/domains/radius/services/policy_service.py` | RADIUS attributes overrides per user. |
| Bandwidth Limiting | ✅ | `app/domains/qos/services/bandwidth_service.py` | Send WISPr attributes for rate limiting. |
| VLAN Assignment | ✅ | `app/domains/topology/services/vlan_service.py` | Dynamic VLAN tagging (Tunnel-Type=13). |
| Session Limit | ✅ | `app/domains/qos/models/qos_policy.py` | Enforce max session duration. |

**🟡 MEDIUM Priority:**
| Feature | Status | Location (Path) | Function Description |
|---------|--------|-----------------|----------------------|
| NAS Groups | ✅ | `app/domains/radius/models/nas_group.py` | Group APs by location or function. |
| NAS Import | ✅ | `app/domains/common/services/import_service.py` | Bulk import NAS devices from CSV. |
| NAS Health Status | ✅ | `app/domains/radius/services/nas_status.py` | Ping/Echo check to see if NAS is up. |
| Time Quotas | ✅ | `app/domains/billing/services/quota_service.py` | Enforce X hours per day/week/month. |
| Data Quotas | ✅ | `app/domains/billing/services/quota_service.py` | Enforce X GB per period. |
| Quota Reset | ✅ | `app/tasks/scheduler.py` | Cron job to reset counters periodically. |
| QoS Priority | ✅ | `app/domains/qos/models/qos_profile.py` | Traffic priority tagging. |

**🟢 LOW Priority:**
| Feature | Status | Location (Path) | Function Description |
|---------|--------|-----------------|----------------------|
| Dynamic NAS | ✅ | `app/domains/radius/services/dynamic_nas.py` | Auto-learn NAS from incoming requests (insecure). |
| Quota Alerts | ✅ | `app/domains/notification/services/alert_service.py` | Notify user when 80/90/100% quota used. |

### 3.2 CoA - Change of Authorization (🔵 Go Engine)

> **Note:** CoA features executed by Go Engine, orchestrated by FastAPI.
> **Location:** `go_engine/internal/coa/`

**🔴 HIGH Priority:**
| Feature | Status | Engine | Location (Path) | Function Description |
|---------|--------|--------|-----------------|----------------------|
| Disconnect Session | ✅ | 🔵 Go | `go_engine/internal/coa/sender.go` | Send Packet of Disconnect (PoD) to NAS. |
| CoA Sender | ✅ | 🔵 Go | `go_engine/internal/coa/connector.go` | UDP transport handling for CoA packets. |

**🟡 MEDIUM Priority:**
| Feature | Status | Engine | Location (Path) | Function Description |
|---------|--------|--------|-----------------|----------------------|
| Mass Disconnect | ✅ | 🔵 Go | `go_engine/internal/coa/batch.go` | Concurrent disconnects for N users. |

**🟢 LOW Priority:**
| Feature | Status | Engine | Location (Path) | Function Description |
|---------|--------|--------|-----------------|----------------------|
| Bandwidth Change (Live) | ✅ | 🔵 Go | `go_engine/internal/coa/attributes.go` | Update rate limit attrs on active session. |
| VLAN Reassignment (Live) | ✅ | 🔵 Go | `go_engine/internal/coa/attributes.go` | Change VLAN tag on active session. |

---

## 4. 🎫 Hotspot & Voucher System (🐍 FastAPI)

### 4.1 Captive Portal

**🔴 HIGH Priority:**
| Feature | Status | Location (Path) | Function Description |
|---------|--------|-----------------|----------------------|
| Custom Login Page | ✅ | `frontend/app/portal/page.tsx` | Main entry point for guest authentication. |
| Multiple Login Methods | ✅ | `frontend/app/portal/components/LoginForm.tsx` | Tabs for Student, Guest, Voucher login. |
| Single Voucher Create | ✅ | `app/domains/billing/services/voucher_service.py` | Create individual voucher code. |
| Batch Generation | ✅ | `app/domains/billing/services/voucher_service.py` | Create 100+ vouchers in transaction. |
| Time-limited Vouchers | ✅ | `app/domains/billing/models/voucher.py` | Voucher expires X hours after first use. |
| Validity Period | ✅ | `app/domains/billing/models/voucher.py` | Voucher valid until specific absolute date. |
| One-time Use | ✅ | `app/domains/billing/models/voucher.py` | Flag to invalidate after single login. |

**🟡 MEDIUM Priority:**
| Feature | Status | Location (Path) | Function Description |
|---------|--------|-----------------|----------------------|
| Terms & Conditions | ✅ | `app/domains/policy/models/tos.py` | Checkbox requirement before login. |
| Voucher Templates | ✅ | `app/domains/billing/models/template.py` | Predefined price/duration/bandwidth plans. |
| Voucher Printing (PDF) | ✅ | `app/domains/billing/reports/voucher_pdf.py` | Generate printable A4 PDF card sheet. |
| Voucher QR Code | ✅ | `app/domains/billing/services/qr_service.py` | Encoded login URL for instant access. |
| Voucher Revocation | ✅ | `app/domains/billing/services/voucher_service.py` | Force expire or delete valid voucher. |
| Voucher Usage Report | ✅ | `app/domains/analytics/services/report_service.py` | Voucher creation vs usage stats. |
| Data-limited Vouchers | ✅ | `app/domains/billing/models/voucher.py` | Cap voucher by MB/GB usage. |

**🟢 LOW Priority:**
| Feature | Status | Location (Path) | Function Description |
|---------|--------|-----------------|----------------------|
| Custom CSS/Branding | 📋 | `frontend/styles/portal_theme.css` | Allow admin to upload CSS (Pending). |
| Multi-language Portal | 📋 | `frontend/i18n/` | i18n support for ID/EN. |
| Thermal Printer Support | 📋 | `app/api/v1/endpoints/printer.py` | Direct ESC/POS printing. |
| Multi-use Vouchers | 📋 | `app/domains/billing/models/voucher.py` | Shared code for multiple devices. |

---

## 5. 🧠 Network Intelligence - ML (🐍 FastAPI + TaskIQ)

### 5.1 Anomaly & Networking ML

**🔴 HIGH Priority (To Be Implemented):**
| Feature | Status | Algorithm | Location (Path) | Function Description |
|---------|--------|-----------|-----------------|----------------------|
| User Traffic Anomaly | ✅ | Z-Score | `app/domains/analytics/services/anomaly_service.py` | Detect unusual bandwidth spikes. |
| User Behavior Anomaly | ✅ | IsolationForest | `app/domains/analytics/ml/behavior_model.py` | Identify non-standard usage patterns. |
| Brute-force Detection | ✅ | Rule-based | `app/domains/analytics/services/security_service.py` | Detect rapid auth failures. |
| **Traffic Forecast** | ✅ | LinearRegression | `app/domains/analytics/ml/forecasting.py` | Predict next week's bandwidth needs. |
| **User Segmentation** | ✅ | KMeans | `app/domains/analytics/ml/clustering.py` | Cluster users by usage type. |
| **Device Anomaly** | ✅ | IsolationForest | `app/domains/analytics/ml/anomaly.py` | Unusual device fingerprints. |
| **Device Fingerprinting** | ✅ | Cluster/Classify | `app/domains/analytics/ml/fingerprinting.py` | Identify OS/Vendor from MAC OUI + DHCP. |
| **MAC Spoofing Detection** | ✅ | Rule-based | `app/domains/security/services/spoofing_service.py` | Detect simultaneous use of MAC. |
| **Rogue Device Detection** | ✅ | Rule-based | `app/domains/topology/services/rogue_service.py` | Identify unknown APs. |
| **UX Score** | ✅ | Composite | `app/domains/analytics/services/scoring_service.py` | Connection quality metric. |
| **Security Risk Score** | ✅ | Composite | `app/domains/analytics/services/scoring_service.py` | User risk profile. |
| **Network Health Score** | ✅ | Composite | `app/domains/analytics/services/scoring_service.py` | Overall system grade. |
| **Growth Prediction** | ✅ | LinearRegression | `app/domains/analytics/ml/growth.py` | User onboarding trend. |

**🟡 MEDIUM Priority:**
| Feature | Status | Algorithm | Location (Path) | Function Description |
|---------|--------|-----------|-----------------|----------------------|
| AP Anomaly Detection | ✅ | Z-Score | `app/domains/analytics/services/anomaly_service.py` | Detect overloaded APs. |
| Suspicious Traffic | ✅ | Threshold | `app/domains/analytics/services/security_service.py` | Flag potential port scans/DDoS. |
| Usage Pattern Analysis | ✅ | Statistical | `app/domains/analytics/services/stats_service.py` | Calculate peak hours/days. |
| AP Health Score | ✅ | Composite | `app/domains/analytics/services/health_service.py` | 0-100 score based heavily on uptime/load. |
| Capacity Forecast | ✅ | LinearRegression | `app/domains/analytics/ml/forecasting.py` | Predict saturation date. |

---

## 6. 📊 Dashboard & Reporting (🐍 FastAPI)

### 6.1 Real-time Dashboard

**🔴 HIGH Priority:**
| Widget | Status | Location (Path) | Function Description |
|--------|--------|-----------------|----------------------|
| Active Users | ✅ | `app/domains/radius/services/session_service.py` | Count current online sessions. |
| Active Sessions | ✅ | `app/domains/radius/services/session_service.py` | List active session details. |
| Executive Summary | ✅ | `app/domains/analytics/services/dashboard_service.py` | Aggregate KPIs for top cards. |
| Network Operations | ✅ | `app/domains/analytics/services/dashboard_service.py` | Technical metrics summary. |
| Auth Success/Fail | ✅ | `app/domains/analytics/services/stats_service.py` | Login ratio chart. |
| Active Alerts | ✅ | `app/domains/notification/services/alert_service.py` | List unresolved triggered alerts. |

**🟡 MEDIUM Priority:**
| Widget | Status | Location (Path) | Function Description |
|--------|--------|-----------------|----------------------|
| Concurrent per AP | ✅ | `app/domains/analytics/services/device_stats.py` | Users distribution by AP. |
| Bandwidth Usage | ✅ | `app/domains/analytics/services/flow_stats.py` | Real-time throughput graph. |
| User Analytics | ✅ | `app/domains/analytics/services/user_stats.py` | Top user charts. |
| Security Dashboard | ✅ | `app/domains/analytics/services/security_stats.py` | Threat map/list. |
| Capacity Planning | ✅ | `app/domains/analytics/services/capacity_stats.py` | Forecast tables. |
| Site Overview | ✅ | `app/domains/analytics/services/site_stats.py` | Metrics grouped by Location. |

### 6.2 Reporting (🐍 FastAPI + TaskIQ)

**🔴 HIGH Priority:**
| Feature | Status | Location (Path) | Function Description |
|---------|--------|-----------------|----------------------|
| CSV Export | ✅ | `app/domains/common/services/export_service.py` | Raw data dump endpoint. |
| **Excel Export** | ✅ | `app/domains/common/services/export_service.py` | XLSX formatting support for audit/docs. |

**🟡 MEDIUM Priority:**
| Feature | Status | Location (Path) | Function Description |
|---------|--------|-----------------|----------------------|
| Daily Usage Summary | ✅ | `app/tasks/reporting.py` | Scheduled email with daily stats. |
| Weekly Analytics | ✅ | `app/tasks/reporting.py` | Scheduled email with weekly trends. |
| User Activity Report | ✅ | `app/domains/analytics/reports/activity_pdf.py` | Detailed per-user activity log. |
| Voucher Usage Report | ✅ | `app/domains/analytics/reports/voucher_pdf.py` | Voucher creation vs usage stats. |
| Monthly SLA Report | ✅ | `app/domains/analytics/reports/sla_pdf.py` | Uptime and reliability report. |
| PDF Export | ✅ | `app/domains/common/services/pdf_service.py` | Generic PDF generation service. |
| Scheduled Email | ✅ | `app/core/notifications/email.py` | SMTP integration for recurring mails. |
| Security Incident Report | ✅ | `app/domains/analytics/reports/security_pdf.py` | List of security events. |
| **Capacity Trend Report** | ✅ | `app/domains/analytics/reports/capacity_pdf.py` | Long-term planning doc. |

---

## 7. 🎓 Campus-Specific Features (🐍 FastAPI)

### 7.1 Academic & Exam Mode

**🔴 HIGH Priority:**
| Feature | Status | Location (Path) | Function Description |
|---------|--------|-----------------|----------------------|
| NIM-based Auth | ✅ | `app/domains/auth/services/academic_auth.py` | Regex validation for student IDs. |
| Device Limit (3) | ✅ | `app/domains/qos/services/session_service.py` | Strict max-device enforcement. |
| Exam Period Toggle | ✅ | `app/domains/policy/services/exam_service.py` | Master switch for exam mode restrictions. |
| Bandwidth Boost | ✅ | `app/domains/qos/models/qos_profile.py` | High-priority QoS during exams. |

**🟡 MEDIUM Priority:**
| Feature | Status | Location (Path) | Function Description |
|---------|--------|-----------------|----------------------|
| Semester Configuration | ✅ | `app/domains/academic/models/semester.py` | Define academic calendar periods. |
| Academic Year Settings | ✅ | `app/domains/academic/models/academic_year.py` | Group semesters by year. |
| Holiday Calendar | ✅ | `app/domains/academic/models/holiday.py` | Define days for special policy application. |
| Whitelist Domains | ✅ | `app/domains/policy/models/whitelist.py` | Walled garden allowed sites. |
| Block Social Media | ✅ | `app/domains/policy/services/firewall_service.py` | L7 blocking rules (simulated via DNS/IP). |
| Per-room Policies | ✅ | `app/domains/topology/models/room.py` | Apply policy based on NAS location (Room). |
| Auto-deactivate | ✅ | `app/tasks/lifecycle.py` | Cron to disable accounts after graduation. |
| Student Portal | 📋 | `frontend/app/student/page.tsx` | Self-service academics view (Future). |
| Semester Activation | ✅ | `app/tasks/lifecycle.py` | Auto-activate students for new semester. |
| Graduate Deactivation | 📋 | `app/tasks/lifecycle.py` | Archive alumni accounts. |
| Department Quotas | ✅ | `app/domains/qos/services/group_service.py` | Aggregate bandwidth per Faculty. |
| Lab Network Profiles | ✅ | `app/domains/topology/models/lab_profile.py` | Specific VLANs/ACLs for Labs. |
| Staff Priority | ✅ | `app/domains/qos/models/qos_profile.py` | Priority queuing for staff group. |
| Event Creation | ✅ | `app/domains/event/models/event.py` | Schedule temp network events. |
| Event Vouchers | ✅ | `app/domains/event/services/event_voucher.py` | Generate codes linked to specific event. |
| Event Bandwidth | ✅ | `app/domains/event/services/event_qos.py` | Temp QoS override for event duration. |
| Guest List Import | ✅ | `app/domains/event/services/guest_import.py` | Bulk invite attendees from Excel. |

**🟢 LOW Priority:**
| Feature | Status | Location (Path) | Function Description |
|---------|--------|-----------------|----------------------|
| Research VLAN | 📋 | `app/domains/topology/models/vlan_profile.py` | Isolated network for research projects. |
| Event Reports | 📋 | `app/domains/event/reports/post_event.py` | Stats summary after event end. |

---

## 8. 🔒 Security & Compliance (🐍 FastAPI)

**🔴 HIGH Priority (Implemented):**
| Feature | Status | Location (Path) | Function Description |
|---------|--------|-----------------|----------------------|
| Zero Trust Architecture | ✅ | `app/core/dependencies.py` | Always-verify API security model. |
| Audit Logging | ✅ | `app/domains/audit/services/audit_service.py` | Immutable transaction logs. |
| Rate Limiting | ✅ | `app/core/middleware/rate_limit.py` | Redis-based API throttling. |
| JWT Authentication | ✅ | `app/core/security/jwt.py` | Stateless access tokens. |
| Argon2id Hashing | ✅ | `app/core/security/pwd.py` | Secure password storage. |
| IP Whitelist | ✅ | `app/domains/radius/models/nas.py` | Restrict RADIUS clients. |
| RBAC | ✅ | `app/core/permissions.py` | Role-based Authorization. |
| Session Encryption | ✅ | `infrastructure/nginx/ssl/` | TLS 1.3 enforcement. |
| **OWASP Compliance** | ✅ | `docs/security/OWASP.md` | Alignment with ASVS standards. |
| Privacy Levels | ✅ | `app/domains/userman/models/privacy.py` | Data classification tags. |
| Data Retention | ✅ | `app/tasks/cleanup.py` | Auto-delete old logs (30/90 days). |
| GDPR Anonymization | ✅ | `app/domains/userman/services/privacy_service.py` | Mask PII in exports/logs. |
| Right to Erasure | ✅ | `app/domains/userman/services/privacy_service.py` | Hard delete user data. |

**🟡 MEDIUM Priority:**
| Feature | Status | Location (Path) | Function Description |
|---------|--------|-----------------|----------------------|
| Backup & Recovery | ✅ | `infrastructure/scripts/backup.sh` | Database dump and restore tools. |
| Data Portability | ✅ | `app/domains/userman/services/export_service.py` | User data export JSON. |
| Legal Hold | ✅ | `app/domains/audit/models/legal_hold.py` | Prevent deletion of evidence. |
| Consent Tracking | ✅ | `app/domains/userman/models/consent.py` | Log user agreement to TOS. |

---

## 9. ⚖️ Policy Engine (🐍 FastAPI)

**🔴 HIGH Priority:**
| Feature | Status | Location (Path) | Function Description |
|---------|--------|-----------------|----------------------|
| Policy CRUD | ✅ | `app/domains/policy/services/policy_service.py` | Manage rule definitions. |
| Policy Conditions | ✅ | `app/domains/policy/engine/conditions.py` | Evaluators (e.g., "if time > 18:00"). |
| Policy Actions | ✅ | `app/domains/policy/engine/actions.py` | Effectors (e.g., "return VLAN 20"). |
| Policy Priority | ✅ | `app/domains/policy/models/policy.py` | Order of execution. |
| Policy Effects | ✅ | `app/domains/policy/engine/decision.py` | Permit/Deny logic. |
| Authorization Scope | ✅ | `app/domains/policy/engine/scopes.py` | Apply at login time. |
| Condition Validation | ✅ | `app/domains/policy/schemas/condition.py` | Pydantic validation of logic JSON. |
| Action Validation | ✅ | `app/domains/policy/schemas/action.py` | Pydantic validation of outcome JSON. |
| Sandboxed Render | ✅ | `app/core/utils/template.py` | Safe Jinja2 rendering. |

**🟡 MEDIUM Priority:**
| Feature | Status | Location (Path) | Function Description |
|---------|--------|-----------------|----------------------|
| Logic Operators | ✅ | `app/domains/policy/engine/logic.py` | AND/OR/NOT support. |
| Accounting Scope | ✅ | `app/domains/policy/engine/scopes.py` | Apply during session updates. |
| Post-Auth Scope | ✅ | `app/domains/policy/engine/scopes.py` | Apply immediately after login. |
| CoA Scope | ✅ | `app/domains/policy/engine/scopes.py` | Trigger mid-session changes. |
| Time-based Policies | ✅ | `app/domains/policy/services/time_policy.py` | Schedule-aware rules. |
| Risk Calculation | ✅ | `app/domains/analytics/services/risk_service.py` | Dynamic risk scoring. |
| **Rust Integration** | ✅ | `rust_engine/src/security.rs` | Offload evaluation to Rust. |

**🟢 LOW Priority:**
| Feature | Status | Location (Path) | Function Description |
|---------|--------|-----------------|----------------------|
| Hit Counter | ✅ | `app/domains/policy/services/stats_service.py` | Count policy matches. |

---

## 10. 🏢 Topology & Assets (🐍 FastAPI)

**🔴 HIGH Priority:**
| Feature | Status | Location (Path) | Function Description |
|---------|--------|-----------------|----------------------|
| Site CRUD | ✅ | `app/domains/topology/services/site_service.py` | Manage physical locations. |
| VLAN CRUD | ✅ | `app/domains/topology/services/vlan_service.py` | Manage network segments. |
| Subnet CRUD | ✅ | `app/domains/topology/services/subnet_service.py` | Manage IP ranges (CIDR). |
| VLAN-Site Mapping | ✅ | `app/domains/topology/models/vlan.py` | Bind VLANs to Sites. |
| Manual Payment | ✅ | `app/domains/billing/services/payment_service.py` | Record offline payments. |
| Transaction Ledger | ✅ | `app/domains/billing/models/ledger.py` | Immutable financial log. |
| Transaction UUID | ✅ | `app/domains/billing/models/transaction.py` | Unique ID generation. |
| Price Snapshot | ✅ | `app/domains/billing/models/pricing.py` | Lock price at purchase time. |
| Payment Status | ✅ | `app/domains/billing/models/transaction.py` | State machine (Pending->Paid). |
| Webhook Handler | ✅ | `app/api/v1/endpoints/webhooks.py` | Receive payment gateway callbacks. |

**🟡 MEDIUM Priority:**
| Feature | Status | Location (Path) | Function Description |
|---------|--------|-----------------|----------------------|
| Site Categories | ✅ | `app/domains/topology/models/site_category.py` | Classify sites (Lab, Office). |
| Site Timezone | ✅ | `app/domains/topology/models/site.py` | Local timezone support. |
| Site Status | ✅ | `app/domains/topology/models/site.py` | Operational state tracking. |
| Room CRUD | ✅ | `app/domains/topology/services/room_service.py` | Manage internal spaces. |
| Room Functions | ✅ | `app/domains/topology/models/room_function.py` | Metadata (MDF, IDF, Classroom). |
| Room Floor Mapping | ✅ | `app/domains/topology/models/room.py` | Vertical location. |
| Room-NAS Mapping | ✅ | `app/domains/topology/models/room_nas.py` | Device placement. |
| Rack CRUD | ✅ | `app/domains/topology/services/rack_service.py` | Manage server racks. |
| Rack Units | ✅ | `app/domains/topology/models/rack.py` | U-height capacity tracking. |
| Rack-Device Mapping | ✅ | `app/domains/topology/models/rack_device.py` | Device positioning in rack. |
| Topology Links | ✅ | `app/domains/topology/models/link.py` | Physical connections (Port A -> Port B). |
| Link Types | ✅ | `app/domains/topology/models/link.py` | Fiber/Copper/Wireless media. |
| Topology Visual | ✅ | `app/domains/topology/services/visual_service.py` | Graph data structure for UI. |
| Subnet Utilization | ✅ | `app/domains/topology/services/ipam_service.py` | Calc % used IPs. |
| IP Allocation | ✅ | `app/domains/topology/services/ipam_service.py` | Assign IP to user/device. |
| Location Dashboard | ✅ | `app/domains/topology/services/geo_service.py` | Map view of sites. |
| Midtrans Integration | 📋 | `app/domains/billing/gateways/midtrans.py` | Payment gateway (ID). |
| Xendit Integration | 📋 | `app/domains/billing/gateways/xendit.py` | Payment gateway (ID). |
| Virtual Account | 📋 | `app/domains/billing/models/va.py` | Bank VA generation. |
| E-Wallet | 📋 | `app/domains/billing/models/ewallet.py` | QRIS/E-Wallet support. |
| QRIS | 📋 | `app/domains/billing/models/qris.py` | QR Code payment standard. |
| Refund Support | ✅ | `app/domains/billing/services/refund_service.py` | Process transaction reversals. |
| Invoice Generation | ✅ | `app/domains/billing/services/invoice_service.py` | Generate PDF invoices. |

**🟢 LOW Priority:**
| Feature | Status | Location (Path) | Function Description |
|---------|--------|-----------------|----------------------|
| GPS Coordinates | ✅ | `app/domains/topology/models/site.py` | Lat/Long storage. |
| Site Metadata | ✅ | `app/domains/topology/models/site.py` | JSONB extra fields. |
| Power Capacity | ✅ | `app/domains/topology/models/rack.py` | kVA tracking. |
| UPS Status | ✅ | `app/domains/topology/models/rack.py` | Power backup flag. |
| AC Status | ✅ | `app/domains/topology/models/rack.py` | Cooling status flag. |
| Rack Types | ✅ | `app/domains/topology/models/rack.py` | Enclosure spec (42U, Wall). |
| Power Tracking | ✅ | `app/domains/topology/services/power_service.py` | Energy consumption monitoring. |
| **Topology Export** | ✅ | `app/domains/topology/services/visual_service.py` | Export diagram to Visio/SVG. |
| **DHCP Integration** | ✅ | `app/domains/ipam/services/dhcp_integration_service.py` | Sync leases with DHCP server. |
| Credit Card | 📋 | `app/domains/billing/gateways/stripe.py` | CC processing. |
| Stripe Integration | 📋 | `app/domains/billing/gateways/stripe.py` | International payments. |

---

## 11. 🖥️ Frontend (Next.js + React)

**🔴 HIGH Priority:**
| Feature | Status | Location (Path) | Function Description |
|---------|--------|-----------------|----------------------|
| Dashboard | ✅ | `frontend/app/dashboard/page.tsx` | Main KPI overview. |
| User Management | ✅ | `frontend/app/users/page.tsx` | CRUD UI for users. |
| NAS Management | ✅ | `frontend/app/nas/page.tsx` | CRUD UI for devices. |
| Session Viewer | ✅ | `frontend/components/radius/SessionList.tsx` | Active user list. |
| Data Tables | ✅ | `frontend/components/common/DataTable.tsx` | Reusable table component. |
| Guest Reg. UI | ✅ | `frontend/app/portal/register/page.tsx` | Public registration form. |
| Password Reset UI | ✅ | `frontend/app/portal/reset/page.tsx` | Password recovery form. |
| **Error Handling** | ✅ | `frontend/components/common/ErrorBoundary.tsx` | Graceful failure UI. |

**🟡 MEDIUM Priority:**
| Feature | Status | Location (Path) | Function Description |
|---------|--------|-----------------|----------------------|
| Analytics Pages | ✅ | `frontend/app/analytics/page.tsx` | Charts and reports view. |
| **Settings Pages** | ✅ | `frontend/app/settings/page.tsx` | System config forms. |
| **Responsive Design** | ✅ | `frontend/styles/globals.css` | Mobile media queries. |
| Search Everything | ✅ | `frontend/components/layout/GlobalSearch.tsx` | Cross-domain search bar. |
| Charts (Recharts) | ✅ | `frontend/components/charts/` | Visualization components. |
| **Loading States** | ✅ | `frontend/components/common/Skeleton.tsx` | Skeleton loaders. |

**🟢 LOW Priority:**
| Feature | Status | Location (Path) | Function Description |
|---------|--------|-----------------|----------------------|
| Dark Mode | ✅ | `frontend/context/ThemeContext.tsx` | Light/Dark theme toggle. |
| Profile Page | ✅ | `frontend/app/profile/page.tsx` | User self-service settings. |

---

## 12. 🏗️ Platform & Infrastructure

**🔴 HIGH Priority (Implemented):**
| Feature | Status | Location (Path) | Function Description |
|---------|--------|-----------------|----------------------|
| Docker Deployment | ✅ | `docker-compose.yml` | Container orchestration. |
| PostgreSQL/TimescaleDB | ✅ | `infrastructure/db/` | Primary storage. |
| Redis Cache | ✅ | `infrastructure/redis/` | Hot data and locks. |
| RabbitMQ Queue | ✅ | `infrastructure/rabbitmq/` | Msg broker for Engines. |
| TaskIQ Workers | ✅ | `backend/app/tasks/` | Background job processing. |
| Healthchecks | ✅ | `docker-compose.yml` | Container health probes. |
| Multi-site Support | ✅ | `app/core/config.py` | Tenant/Site context logic. |

**🟡 MEDIUM Priority:**
| Feature | Status | Location (Path) | Function Description |
|---------|--------|-----------------|----------------------|
| Prometheus Metrics | ✅ | `app/core/metrics.py` | Expose /metrics endpoint. |
| Feature Toggle System | ✅ | `app/domains/system/services/feature_service.py` | SuperAdmin-controlled feature flags. |

**🟢 LOW Priority:**
| Feature | Status | Location (Path) | Function Description |
|---------|--------|-----------------|----------------------|
| Horizontal Scaling | 📋 | `k8s/` | Kubernetes manifests (Future). |
| High Availability | 📋 | `infrastructure/ha/` | Failover config (Future). |

---

# 🔵 PART 2: Go Engine Domain (Network Plane)

> **Location:** `go_engine/internal/`
> **Role:** Low-level network protocols, high concurrency device management.

## 13. 📊 Zabbix Integration (🔵 Go Engine)

### 13.1 Device Monitoring

**🔴 HIGH Priority:**
| Feature | Status | Engine | Location (Path) | Function Description |
|---------|--------|--------|-----------------|----------------------|
| Host Auto-sync | ✅ | 🔵 Go | `go_engine/internal/zabbix/sync.go` | Sync DB NAS list to Zabbix. |
| ICMP Ping | ✅ | Zabbix | `zabbix_server.conf` | Native Zabbix reachability check. |
| SNMP Interface | ✅ | 🔵 Go | `go_engine/internal/snmp/poller.go` | Collect ifInOctets/ifOutOctets. |
| Wireless Clients | ✅ | 🔵 Go | `go_engine/internal/snmp/wifi.go` | Poll client count OIDs. |
| Uptime | ✅ | Zabbix | `zabbix_agentd.conf` | System uptime monitoring. |
| Webhook Integration | ✅ | 🔵 Go | `go_engine/internal/zabbix/webhook.go` | Receive Zabbix alerts. |
| Alert Dashboard | ✅ | 🐍 API | `app/domains/monitoring/services/alert_service.py` | Display alerts in UI. |
| Email Alerts | ✅ | TaskIQ | `app/tasks/notifications.py` | Send alert emails. |

**🟡 MEDIUM Priority:**
| Feature | Status | Engine | Location (Path) | Function Description |
|---------|--------|--------|-----------------|----------------------|
| CPU/Memory | ✅ | Zabbix | `zabbix_template_os_linux` | Resource usage monitoring. |
| Alert Acknowledge | ✅ | 🔵 Go | `go_engine/internal/zabbix/ack.go` | Bi-directional ACK sync. |
| Telegram Alerts | 📋 | TaskIQ | `app/domains/notification/channels/telegram.py` | Instant messaging alerts. |
| Escalation Rules | ✅ | 🐍 API | `app/domains/monitoring/services/escalation.py` | Alert routing logic. |

---

## 14. 🔧 Device Automation (🔵 Go Engine)

**🔴 HIGH Priority:**
| Feature | Status | Protocol | Location (Path) | Function Description |
|---------|--------|----------|-----------------|----------------------|
| CoA Sender | ✅ | UDP :3799 | `go_engine/internal/coa/sender.go` | Disconnect users immediately. |
| Zabbix Sync | ✅ | HTTP | `go_engine/internal/zabbix/client.go` | Keep monitoring inventory updated. |

**🟡 MEDIUM Priority:**
| Feature | Status | Protocol | Location (Path) | Function Description |
|---------|--------|----------|-----------------|----------------------|
| SNMP Polling | ✅ | UDP :161 | `go_engine/internal/snmp/poller.go` | Periodic stats collection. |
| Mass Disconnect | ✅ | UDP :3799 | `go_engine/internal/coa/batch.go` | Bulk session termination. |

**🟢 LOW Priority:**
| Feature | Status | Protocol | Location (Path) | Function Description |
|---------|--------|----------|-----------------|----------------------|
| SSH Config Push | ✅ | TCP :22 | `go_engine/internal/ssh/deploy.go` | Secure config deployment. |
| **Device Discovery** | ✅ | UDP :161 | `go_engine/internal/discovery/service.go` | Net scan for new devices. |

---

## 15. 🔧 Config Management (🔵 Go Engine + 🐍 FastAPI)

### 15.1 Config Templates (🐍 FastAPI)

**🔴 HIGH Priority:**
| Feature | Status | Location (Path) | Function Description |
|---------|--------|-----------------|----------------------|
| Sandboxed Render | ✅ | `app/core/utils/template.py` | Jinja2 Isolation. |
| Secret Sanitization | ✅ | `app/core/utils/crypto.py` | Hide passwords in logs. |

**🟡 MEDIUM Priority:**
| Feature | Status | Location (Path) | Function Description |
|---------|--------|-----------------|----------------------|
| Template CRUD | ✅ | `app/domains/config/services/template_service.py` | Manage config snippets. |
| Template Versioning | ✅ | `app/domains/config/models/template.py` | History of changes. |
| Template Approval | ✅ | `app/domains/config/services/approval_service.py` | Review workflow. |
| Template Variables | ✅ | `app/domains/config/services/var_service.py` | Dynamic placeholders. |
| Template Preview | ✅ | `app/domains/config/services/render_service.py` | Dry-run generation. |
| Vendor Support | ✅ | `app/domains/config/vendors/` | Adapters for Cisco, Mikrotik. |
| Deployment History | ✅ | `app/domains/config/models/deployment.py` | Log of applied configs. |
| Push Config | ✅ | `go_engine/internal/ssh/push.go` | Execute push. |
| Pull Running Config | ✅ | `go_engine/internal/ssh/pull.go` | Backup current state. |
| Scheduled Backup | ✅ | `app/tasks/backup.py` | Cron for config backup. |
| Dry Run | ✅ | `go_engine/internal/ssh/dryrun.go` | Test without commit. |

**🟢 LOW Priority:**
| Feature | Status | Location (Path) | Function Description |
|---------|--------|-----------------|----------------------|
| **Rollback Support** | ✅ | `app/domains/config/services/rollback_service.py` | Revert to previous version. |
| Config Diff | ✅ | `app/core/utils/diff.py` | Text comparison. |
| **Config Search** | ✅ | `app/domains/config/services/search_service.py` | Find text in backups. |

---

# 🦀 PART 3: Rust Engine Domain (Data Plane)

> **Location:** `rust_engine/src/`
> **Role:** High-speed packet processing and analytics ingestion.

## 16. 🦀 Flow Collection (Rust Engine)

### 16.1 Flow Collectors

**🟡 MEDIUM Priority:**
| Feature | Status | Protocol | Location (Path) | Function Description |
|---------|--------|----------|-----------------|----------------------|
| NetFlow v5 | ✅ | UDP :2055 | `rust_engine/src/netflow/collector.rs` | Packet receiver. |
| NetFlow v9 | ✅ | UDP :2055 | `rust_engine/src/netflow/parser_v9.rs` | Template parser. |
| Flow Storage | ✅ | SQL | `rust_engine/src/db/writer.rs` | TimescaleDB ingest. |
| 1-min Aggregation | ✅ | Internal | `rust_engine/src/netflow/aggregator.rs` | Windowing logic. |
| 5-min Aggregation | ✅ | Internal | `rust_engine/src/netflow/aggregator.rs` | Rollup logic. |
| Top Talkers | ✅ | Internal | `rust_engine/src/analytics/top_n.rs` | Heap-based top N. |

**🟢 LOW Priority:**
| Feature | Status | Protocol | Location (Path) | Function Description |
|---------|--------|----------|-----------------|----------------------|
| **IPFIX** | ✅ | UDP :4739 | `rust_engine/src/ipfix/mod.rs` | Protocol impl. |
| **sFlow** | ✅ | UDP :6343 | `rust_engine/src/sflow/mod.rs` | Protocol impl. |
| **Flow Anomaly** | ✅ | Internal | `rust_engine/src/anomaly.rs` | Rust-based detection. |

### 16.2 High-Performance Cache (Future)

**🟡 MEDIUM Priority:**
| Feature | Status | Performance | Location (Path) | Function Description |
|---------|--------|-------------|-----------------|----------------------|
| **MAC Cache** | ✅ | <1ms | `rust_engine/src/cache.rs` | Fast lookups. |
| **Session Cache** | ✅ | <1ms | `rust_engine/src/cache.rs` | State tracking. |
| **Policy Cache** | ✅ | <1ms | `rust_engine/src/cache.rs` | Rule caching. |

### 16.3 Rust API

**🔴 HIGH Priority:**
| Feature | Status | Endpoint | Location (Path) | Function Description |
|---------|--------|----------|-----------------|----------------------|
| Health Endpoint | ✅ | /health | `rust_engine/src/api/health.rs` | Liveness probe. |

**🟡 MEDIUM Priority:**
| Feature | Status | Endpoint | Location (Path) | Function Description |
|---------|--------|----------|-----------------|----------------------|
| Collector Status | ✅ | /status | `rust_engine/src/api/status.rs` | Flow rates. |
| Cache Stats | ✅ | /stats | `rust_engine/src/api/metrics.rs` | Cache hits/misses. |

**🟢 LOW Priority:**
| Feature | Status | Endpoint | Location (Path) | Function Description |
|---------|--------|----------|-----------------|----------------------|
| **Flow Query** | ✅ | /flows | `rust_engine/src/main.rs` | Direct flow access. |

---

# 📊 PART 4: Summary

## Feature Count by Engine (Audit: 2025-12-18)

| Engine | Total | ✅ | 🟡 | 🔴 | 📋 |
|--------|-------|---:|---:|---:|---:|
| 🐍 **FastAPI + Next.js** | 270 | 247 | 1 | 1 | 21 |
| 🔵 **Go Engine** | 22 | 22 | 0 | 0 | 0 |
| 🦀 **Rust Engine** | 17 | 17 | 0 | 0 | 0 |
| **TOTAL** | **309** | **286** | **1** | **1** | **21** |

## Implementation Roadmap (Updated)

| Phase | Status | Focus | Engine |
|-------|--------|-------|--------|
| **Phase 1** | ✅ 100% | Core Auth, RADIUS | 🐍 FastAPI |
| **Phase 2** | ✅ 100% | CoA, Zabbix, SNMP | 🔵 Go Engine |
| **Phase 3** | ✅ 100% | ML/Analytics, Export | 🐍 TaskIQ |
| **Phase 4** | ✅ 100% | NetFlow, Aggregation | 🦀 Rust Engine |
| **Phase 5** | ✅ 100% | Voucher, Hotspot Backend | 🐍 FastAPI |
| **Phase 6** | ✅ 100% | Dashboard, Frontend | Next.js |
| **Phase 7** | ✅ 100% | Deep ML, Rust Cache, Audit features | All |

---

_Document Version: 4.6_
_Last Updated: 2025-12-19_
_Architecture: Polyglot Enterprise (FastAPI + Go + Rust)_
