# Security Architecture & Compliance
## Enterprise Security Framework CNIAP v2.3.0

> **Version**: 2.2.0  
> **Last Updated**: 17 Januari 2026  
> **Standar**: NIST SP 800-207, OWASP ASVS 5.0, ISO/IEC 27001:2022

---

## 1. Executive Summary

CNIAP mengimplementasikan arsitektur keamanan berlapis (Defense in Depth) dengan prinsip Zero Trust. Setiap komponen dirancang dengan asumsi bahwa serangan dapat terjadi dari mana saja.

### Security Posture Overview

| Aspect | Implementation | Status |
|--------|----------------|--------|
| **Authentication** | JWT RS256 + TOTP MFA | ✅ Implemented |
| **Authorization** | RBAC + ABAC (Context-aware) | ✅ Implemented |
| **Encryption** | TLS 1.3 + AES-256-GCM | ✅ Implemented |
| **DDoS Protection** | eBPF/XDP Shield | ✅ Implemented |
| **SAST** | Semgrep (17 rule packs) | ✅ CI/CD Integrated |
| **DAST** | OWASP ZAP | ✅ CI/CD Integrated |
| **Container Security** | Trivy Scan | ✅ CI/CD Integrated |

---

## 2. Defense in Depth Model

Kami menerapkan 7 lapisan pertahanan (Defense Layers):

```
┌─────────────────────────────────────────────────────────────────┐
│                    LAYER 0: KERNEL (eBPF/XDP)                   │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │  DDoS Mitigation, Packet Filtering < 1µs                  │  │
│  └───────────────────────────────────────────────────────────┘  │
├─────────────────────────────────────────────────────────────────┤
│                    LAYER 1: NETWORK PERIMETER                    │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │  Nginx WAF, Rate Limiting, Geo-Blocking, TLS Termination  │  │
│  └───────────────────────────────────────────────────────────┘  │
├─────────────────────────────────────────────────────────────────┤
│                    LAYER 2: INTERNAL NETWORK                     │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │  Docker Network Isolation, Micro-segmentation             │  │
│  └───────────────────────────────────────────────────────────┘  │
├─────────────────────────────────────────────────────────────────┤
│                    LAYER 3: HOST/OS                              │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │  Ubuntu 24.04 LTS, Non-root Containers, auditd            │  │
│  └───────────────────────────────────────────────────────────┘  │
├─────────────────────────────────────────────────────────────────┤
│                    LAYER 4: APPLICATION                          │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │  Pydantic v2 Validation, RBAC, JWT Auth, CSP              │  │
│  └───────────────────────────────────────────────────────────┘  │
├─────────────────────────────────────────────────────────────────┤
│                    LAYER 5: DATA                                 │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │  PostgreSQL TDE, AES-256 Column Encryption, Backup Enc    │  │
│  └───────────────────────────────────────────────────────────┘  │
├─────────────────────────────────────────────────────────────────┤
│                    LAYER 6: HUMAN                                │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │  TOTP MFA, WebAuthn, Security Awareness, Least Privilege  │  │
│  └───────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
```

### 2.1 Implementasi Per Layer

| Layer | Security Control | Technology |
|-------|------------------|------------|
| **0 - Kernel** | Sub-ms packet filtering | eBPF/XDP (Go Engine) |
| **1 - Perimeter** | DDoS, Rate Limiting, TLS | Nginx WAF, Cloudflare |
| **2 - Internal** | Micro-segmentation | Docker Networks (Isolated) |
| **3 - Host** | Kernel hardening | Ubuntu 24.04, auditd |
| **4 - Application** | Input validation, Auth | Pydantic v2, Argon2id |
| **5 - Data** | Encryption at rest | PostgreSQL TDE, pgcrypto |
| **6 - Human** | MFA, Awareness | TOTP RFC 6238, WebAuthn |

---

## 3. Zero Trust Architecture (NIST SP 800-207)

**Prinsip Utama**: *"Never Trust, Always Verify"*

### 3.1 Identity as the New Perimeter

```
┌─────────────────────────────────────────────────────────────┐
│                     REQUEST FLOW                             │
│                                                              │
│  User/Service                                                │
│       │                                                      │
│       ▼                                                      │
│  ┌─────────────┐                                            │
│  │   Gateway   │──── Verify JWT Signature (RS256)           │
│  └─────┬───────┘                                            │
│        │                                                     │
│        ▼                                                     │
│  ┌─────────────┐                                            │
│  │  Validate   │──── Check Token Expiry                     │
│  │   Claims    │──── Verify User Active                     │
│  └─────┬───────┘──── Check Role/Permission                  │
│        │                                                     │
│        ▼                                                     │
│  ┌─────────────┐                                            │
│  │   Context   │──── Check IP Whitelist                     │
│  │   Engine    │──── Verify Time Window                     │
│  └─────┬───────┘──── Risk Score Analysis                    │
│        │                                                     │
│        ▼                                                     │
│  ┌─────────────┐                                            │
│  │   Access    │──── Grant / Deny / Step-up Auth            │
│  │  Decision   │                                            │
│  └─────────────┘                                            │
└─────────────────────────────────────────────────────────────┘
```

### 3.2 JWT Authentication

| Aspect | Implementation |
|--------|----------------|
| **Algorithm** | RS256 (Asymmetric) |
| **Key Rotation** | 90 days |
| **Access Token TTL** | 15 minutes |
| **Refresh Token TTL** | 7 days |
| **Storage** | HttpOnly, Secure, SameSite=Strict |

```python
# JWT Configuration
JWT_CONFIG = {
    "algorithm": "RS256",
    "access_token_expire_minutes": 15,
    "refresh_token_expire_days": 7,
    "issuer": "cniap.enterprise",
    "audience": "cniap-api"
}
```

### 3.3 Micro-Segmentation

```yaml
# Docker Network Isolation
networks:
  frontend_net:
    internal: false    # Exposed to Nginx
  backend_net:
    internal: true     # API & Engine only
  data_net:
    internal: true     # Database isolated
  monitor_net:
    internal: true     # Monitoring stack

services:
  database:
    networks: [data_net]           # No internet route
  backend:
    networks: [backend_net, data_net]  # Bridge
  frontend:
    networks: [frontend_net]
```

### 3.4 Context-Aware Access Control

| Scenario | Response |
|----------|----------|
| Admin login from unknown IP at 03:00 | Deny or Step-up MFA |
| Rapid API calls (brute force pattern) | Temporary block |
| User accesses resource not owned | Deny (Ownership check) |
| Expired session with valid refresh | Re-authenticate |

---

## 4. OWASP Compliance

### 4.1 OWASP Top 10 2026 Mitigations

| Risk | Mitigation | Implementation |
|------|------------|----------------|
| **A01: Broken Access Control** | ScopeGuard, Ownership checks | `app/core/security/scope.py` |
| **A02: Cryptographic Failures** | Argon2id, AES-256-GCM | `app/core/security/crypto.py` |
| **A03: Injection** | SQLAlchemy ORM, Pydantic | No raw SQL allowed |
| **A04: Insecure Design** | Threat modeling, Security reviews | STRIDE analysis |
| **A05: Security Misconfiguration** | Hardened configs, Secrets management | Docker Secrets |
| **A06: Vulnerable Components** | pip-audit, Trivy scan | CI/CD integrated |
| **A07: Auth Failures** | Rate limiting, MFA | Redis Cell rate limiter |
| **A08: Data Integrity Failures** | Signed releases, SBOM | GitHub Actions |
| **A09: Logging Failures** | Structured logging, SIEM | JSON format to ELK |
| **A10: SSRF** | URL whitelist, Network segmentation | Egress filtering |

### 4.2 OWASP ASVS 5.0 Compliance (Level 2)

| Category | Controls Verified | Status |
|----------|-------------------|--------|
| **V2 Authentication** | Rate limiting (5/min), MFA | ✅ Pass |
| **V3 Session Management** | HttpOnly, Secure, SameSite | ✅ Pass |
| **V5 Input Validation** | Pydantic schemas, length limits | ✅ Pass |
| **V6 Stored Cryptography** | Argon2id, no weak hashes | ✅ Pass |
| **V8 Data Protection** | TLS 1.3, encryption at rest | ✅ Pass |
| **V14 Configuration** | HSTS, CSP, X-Frame-Options | ✅ Pass |

---

## 5. Authentication & Password Policy

### 5.1 Password Requirements

| Requirement | Value |
|-------------|-------|
| **Minimum Length** | 12 characters |
| **Complexity** | Upper + Lower + Number + Special |
| **History** | No reuse of last 5 passwords |
| **Max Age** | 90 days |
| **Lockout** | 5 failed attempts → 15 min lock |

### 5.2 Password Hashing (Argon2id)

```python
# Argon2id Configuration
ARGON2_CONFIG = {
    "time_cost": 4,         # Iterations
    "memory_cost": 65536,   # 64 MB
    "parallelism": 2,       # Threads
    "hash_len": 32,         # Output length
    "salt_len": 16          # Salt length
}
```

### 5.3 Multi-Factor Authentication (MFA)

| Method | Protocol | Status |
|--------|----------|--------|
| **TOTP** | RFC 6238 | ✅ Implemented |
| **WebAuthn** | FIDO2 | ✅ Implemented |
| **Backup Codes** | One-time use | ✅ Implemented |

---

## 6. Network Security

### 6.1 Nginx Hardening

```nginx
# Security Headers
add_header Strict-Transport-Security "max-age=31536000; includeSubDomains; preload" always;
add_header X-Content-Type-Options "nosniff" always;
add_header X-Frame-Options "DENY" always;
add_header Content-Security-Policy "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self';" always;
add_header Referrer-Policy "strict-origin-when-cross-origin" always;
add_header Permissions-Policy "geolocation=(), microphone=(), camera=()" always;

# Hide Server Info
server_tokens off;
more_clear_headers Server;

# Buffer Overflow Protection
client_body_buffer_size 10K;
client_header_buffer_size 1k;
client_max_body_size 8m;
large_client_header_buffers 2 1k;

# Timeout (Slowloris Protection)
client_body_timeout 12;
client_header_timeout 12;
keepalive_timeout 15;
send_timeout 10;

# TLS Configuration
ssl_protocols TLSv1.3;
ssl_ciphers TLS_AES_256_GCM_SHA384;
ssl_prefer_server_ciphers on;
```

### 6.2 Rate Limiting

| Endpoint | Limit | Window |
|----------|-------|--------|
| `/api/auth/login` | 5 | 1 minute |
| `/api/auth/register` | 3 | 10 minutes |
| `/api/auth/password-reset` | 3 | 1 hour |
| `/api/*` (authenticated) | 100 | 1 minute |
| `/api/*` (anonymous) | 30 | 1 minute |

### 6.3 eBPF/XDP DDoS Protection

```
┌─────────────────────────────────────────────────────────────┐
│                       XDP FIREWALL                           │
│                                                              │
│  Incoming Packet                                            │
│       │                                                      │
│       ▼                                                      │
│  ┌─────────────┐                                            │
│  │  XDP Hook   │ ─── Check BPF Map (IP Blacklist)           │
│  │  (NIC)      │                                            │
│  └─────┬───────┘                                            │
│        │                                                     │
│   ┌────┴────┐                                               │
│   │         │                                               │
│   ▼         ▼                                               │
│ [DROP]    [PASS]                                            │
│ O(1)      To App                                            │
│                                                              │
│  Performance: Line-rate filtering                           │
│  Latency: < 1µs per packet                                  │
└─────────────────────────────────────────────────────────────┘
```

---

## 7. Data Security

### 7.1 Encryption at Rest

| Data Type | Encryption | Key Management |
|-----------|------------|----------------|
| **Database** | PostgreSQL TDE | Master key in Vault |
| **Sensitive Columns** | AES-256-GCM | Per-column keys |
| **Backups** | AES-256 | Backup key in Vault |
| **Logs** | Optional | Per-environment |

### 7.2 Encryption in Transit

| Connection | Protocol | Cipher |
|------------|----------|--------|
| Client → Nginx | TLS 1.3 | TLS_AES_256_GCM_SHA384 |
| Nginx → Backend | HTTP (internal) | Docker network isolation |
| Backend → Database | TLS | PostgreSQL SSL |
| Service → Service | mTLS (optional) | Mutual authentication |

### 7.3 Secrets Management

| Environment | Method |
|-------------|--------|
| **Development** | `.env` file (gitignored) |
| **Staging** | Docker Secrets |
| **Production** | Docker Secrets / Kubernetes Secrets |

**Best Practice**: Secrets mounted as files at `/run/secrets/`, not environment variables.

---

## 8. Audit & Logging

### 8.1 Structured Logging (JSON)

```json
{
  "timestamp": "2026-01-17T10:00:00Z",
  "level": "WARNING",
  "service": "backend-api",
  "event": "auth_failed",
  "user_ip": "203.0.113.1",
  "details": {
    "reason": "invalid_password",
    "attempt_count": 3,
    "username": "user@example.com"
  },
  "trace_id": "a1b2c3d4e5",
  "span_id": "f6g7h8i9j0"
}
```

### 8.2 Audit Log Categories

| Category | Events | Retention |
|----------|--------|-----------|
| **Authentication** | Login, logout, MFA, password change | 1 year |
| **Authorization** | Access denied, role changes | 1 year |
| **Data Access** | Read sensitive data, export | 2 years |
| **Data Modification** | Create, update, delete | 2 years |
| **System** | Config changes, deployments | 1 year |

### 8.3 Tamper-Proof Audit Logs

```sql
-- Database trigger prevents modification
CREATE OR REPLACE FUNCTION prevent_audit_modification()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'Audit logs are immutable';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_immutable
BEFORE UPDATE OR DELETE ON audit_logs
FOR EACH ROW EXECUTE FUNCTION prevent_audit_modification();
```

---

## 9. Incident Response Plan (IRP)

### 9.1 Response Phases

```
┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐
│IDENTIFY  │→│ ISOLATE  │→│ ANALYZE  │→│ERADICATE │→│ RECOVER  │→│POST-MORT │
│          │  │          │  │          │  │          │  │          │  │          │
│Alert/    │  │Disconnect│  │Copy logs │  │Patch     │  │Restore   │  │Write RCA │
│Report    │  │Keep live │  │Forensics │  │Rotate    │  │Validate  │  │Update    │
│          │  │          │  │          │  │keys      │  │          │  │rules     │
└──────────┘  └──────────┘  └──────────┘  └──────────┘  └──────────┘  └──────────┘
```

### 9.2 Severity Classification

| Severity | Definition | Response Time |
|----------|------------|---------------|
| **Critical** | Active breach, data exfiltration | < 15 minutes |
| **High** | Attempted breach, vulnerability exploited | < 1 hour |
| **Medium** | Suspicious activity, failed attacks | < 4 hours |
| **Low** | Policy violation, misconfiguration | < 24 hours |

### 9.3 Communication Plan

| Stakeholder | Notification Time | Method |
|-------------|-------------------|--------|
| Security Team | Immediate | PagerDuty/Slack |
| Management | < 1 hour | Email + Call |
| Users (if affected) | < 24 hours | Email |
| Regulators (if required) | < 72 hours | Official channel |

---

## 10. Compliance Matrix

### 10.1 Standards Alignment

| Standard | Coverage | Status |
|----------|----------|--------|
| **NIST SP 800-207** | Zero Trust Architecture | ✅ Compliant |
| **OWASP ASVS 5.0** | Application Security (Level 2) | ✅ Verified |
| **ISO 27001:2022** | Information Security | 🔄 In Progress |
| **PCI DSS 4.0** | Payment Card (if applicable) | ⏳ Not Required |

### 10.2 Security Testing Schedule

| Test Type | Frequency | Tool |
|-----------|-----------|------|
| **SAST** | Every push | Semgrep |
| **DAST** | Every push | OWASP ZAP |
| **Container Scan** | Every build | Trivy |
| **Dependency Audit** | Weekly | pip-audit, pnpm audit |
| **Penetration Test** | Annually | External vendor |

---

## 11. Security Contacts

| Role | Responsibility |
|------|----------------|
| **Security Lead** | Overall security strategy |
| **DevSecOps** | CI/CD security integration |
| **Incident Commander** | Incident response coordination |
| **Data Protection Officer** | Privacy compliance |

---

**Document Version**: 2.2.0  
**Last Updated**: 17 Januari 2026  
**Classification**: Internal Use Only

> *"Security is not a product, but a process."* - Bruce Schneier
