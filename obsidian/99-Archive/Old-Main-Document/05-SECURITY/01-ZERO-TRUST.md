# 🔒 Security Documentation

## 1. Security Architecture Overview

CNIAP mengimplementasikan **Zero Trust Architecture** dengan prinsip:
- Never trust, always verify
- Least privilege access
- Assume breach mentality

---

## 2. Zero Trust Implementation

### 2.1 Trust Zones

```mermaid
flowchart TB
    subgraph "Zone 0: UNTRUSTED"
        style Z0 fill:#f44336,color:#fff
        Z0[Internet<br/>End Users<br/>Attackers]
    end

    subgraph "Zone 1: DMZ"
        style Z1 fill:#ff9800,color:#fff
        Z1[Load Balancer<br/>WAF<br/>Rate Limiting]
    end

    subgraph "Zone 2: APPLICATION"
        style Z2 fill:#4caf50,color:#fff
        Z2[Frontend<br/>Backend API<br/>FreeRADIUS]
    end

    subgraph "Zone 3: DATA"
        style Z3 fill:#2196f3,color:#fff
        Z3[PostgreSQL<br/>Redis<br/>RabbitMQ]
    end

    subgraph "Zone 4: MANAGEMENT"
        style Z4 fill:#9c27b0,color:#fff
        Z4[SSH Bastion<br/>Admin Portal<br/>VPN Only]
    end

    Z0 -->|HTTPS 443| Z1
    Z0 -->|RADIUS 1812| Z2
    Z1 --> Z2
    Z2 --> Z3
    Z4 -.->|VPN| Z2
    Z4 -.->|VPN| Z3
```

### 2.2 Zero Trust Principles Applied

| Principle | Implementation |
|-----------|---------------|
| **Verify explicitly** | JWT validation on every request, RADIUS shared secrets |
| **Least privilege** | RBAC with granular permissions, no default admin |
| **Assume breach** | Audit logging, session monitoring, anomaly detection |

---

## 3. OWASP ASVS Compliance

### 3.1 Coverage Summary

| ASVS Category | Coverage | Status |
|--------------|----------|--------|
| V1: Architecture | ✅ 90% | Implemented |
| V2: Authentication | ✅ 85% | Implemented |
| V3: Session Management | ✅ 80% | Implemented |
| V4: Access Control | ✅ 85% | Implemented |
| V5: Validation | ✅ 75% | In Progress |
| V6: Cryptography | ✅ 70% | In Progress |
| V7: Error Handling | ✅ 80% | Implemented |
| V8: Data Protection | ✅ 75% | In Progress |
| V9: Communication | ✅ 90% | Implemented |

### 3.2 Key Controls

#### V2: Authentication
- [x] MFA support for admin users
- [x] Password hashing with Argon2
- [x] OAuth 2.0 with Google
- [x] Session timeout (configurable)
- [x] Brute force protection

#### V3: Session Management
- [x] Cryptographically random session IDs
- [x] Session stored in Redis (not client)
- [x] Secure cookie flags (HttpOnly, Secure, SameSite)
- [x] Session invalidation on logout
- [x] Absolute timeout (24h)

#### V4: Access Control
- [x] RBAC implementation
- [x] Permission checks on every endpoint
- [x] Resource ownership validation
- [x] API rate limiting

---

## 4. Role-Based Access Control (RBAC)

### 4.1 Role Hierarchy

```mermaid
flowchart TB
    SA[Super Admin<br/>All Permissions]
    SA --> NETADMIN[Network Admin<br/>NAS, RADIUS, IPAM]
    SA --> USERADMIN[User Admin<br/>Users, Vouchers]
    SA --> OPERATOR[Operator<br/>View, Basic Actions]

    NETADMIN --> VIEWER[Viewer<br/>Read Only]
    USERADMIN --> VIEWER
    OPERATOR --> VIEWER
```

### 4.2 Permission Matrix

| Permission | Super Admin | Network Admin | User Admin | Operator | Viewer |
|------------|:-----------:|:-------------:|:----------:|:--------:|:------:|
| `users.create` | ✅ | ❌ | ✅ | ❌ | ❌ |
| `users.read` | ✅ | ✅ | ✅ | ✅ | ✅ |
| `users.update` | ✅ | ❌ | ✅ | ❌ | ❌ |
| `users.delete` | ✅ | ❌ | ✅ | ❌ | ❌ |
| `nas.manage` | ✅ | ✅ | ❌ | ❌ | ❌ |
| `radius.coa` | ✅ | ✅ | ❌ | ✅ | ❌ |
| `vouchers.generate` | ✅ | ❌ | ✅ | ✅ | ❌ |
| `analytics.view` | ✅ | ✅ | ✅ | ✅ | ✅ |
| `settings.modify` | ✅ | ❌ | ❌ | ❌ | ❌ |

### 4.3 Permission Checking Code

```python
from functools import wraps
from fastapi import Depends, HTTPException, status

def require_permission(permission: str):
    """Decorator to check if user has required permission."""
    def decorator(func):
        @wraps(func)
        async def wrapper(*args, current_user = Depends(get_current_user), **kwargs):
            if not current_user.has_permission(permission):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail=f"Permission denied: {permission}"
                )
            return await func(*args, current_user=current_user, **kwargs)
        return wrapper
    return decorator

# Usage
@router.post("/users")
@require_permission("users.create")
async def create_user(user: UserCreate, current_user: User = Depends(get_current_user)):
    ...
```

---

## 5. Authentication Security

### 5.1 Password Policy

| Requirement | Value |
|-------------|-------|
| Minimum length | 12 characters |
| Complexity | Upper, lower, number, symbol |
| History | Cannot reuse last 5 |
| Expiration | 90 days (optional) |
| Lockout | 5 failures → 30 min lock |

### 5.2 Token Security

**JWT Configuration:**
```python
JWT_CONFIG = {
    "algorithm": "HS256",
    "access_token_expire": timedelta(hours=1),
    "refresh_token_expire": timedelta(days=7),
    "issuer": "campus-nms",
    "audience": "campus-nms-api"
}
```

**Token Validation:**
- Signature verification
- Expiration check
- Issuer validation
- Audience validation
- Token revocation check (Redis blacklist)

---

## 6. Audit Logging

### 6.1 What We Log

| Event Type | Logged Fields |
|------------|--------------|
| Authentication | user, ip, method, result, timestamp |
| Authorization | user, resource, action, permitted, timestamp |
| Data Access | user, table, operation, record_id, timestamp |
| Configuration | user, setting, old_value, new_value, timestamp |
| RADIUS | nas, username, mac, result, attributes |

### 6.2 Log Format

```json
{
  "timestamp": "2025-01-01T12:00:00Z",
  "level": "INFO",
  "event_type": "auth.login",
  "user": "admin@politala.ac.id",
  "ip_address": "192.168.1.100",
  "user_agent": "Mozilla/5.0...",
  "action": "login",
  "result": "success",
  "details": {
    "method": "password",
    "mfa_used": true
  }
}
```

### 6.3 Log Retention

| Log Type | Retention | Storage |
|----------|-----------|---------|
| Security events | 2 years | TimescaleDB |
| Access logs | 1 year | TimescaleDB |
| Debug logs | 30 days | File system |
| RADIUS accounting | 1 year | TimescaleDB |

---

## 7. Network Security

### 7.1 TLS Configuration

```nginx
# Nginx TLS Config
ssl_protocols TLSv1.2 TLSv1.3;
ssl_ciphers ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256;
ssl_prefer_server_ciphers on;
ssl_session_timeout 1d;
ssl_session_cache shared:SSL:50m;
ssl_stapling on;
ssl_stapling_verify on;
```

### 7.2 Security Headers

| Header | Value | Purpose |
|--------|-------|---------|
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains` | Force HTTPS |
| `X-Content-Type-Options` | `nosniff` | Prevent MIME sniffing |
| `X-Frame-Options` | `DENY` | Prevent clickjacking |
| `Content-Security-Policy` | `default-src 'self'` | XSS protection |
| `X-XSS-Protection` | `1; mode=block` | XSS filter |

---

## 8. Incident Response

### 8.1 Security Alert Triggers

| Trigger | Threshold | Action |
|---------|-----------|--------|
| Failed logins | 10 in 5 min | Alert + temp block IP |
| Privilege escalation attempt | Any | Alert + session terminate |
| Unusual access pattern | ML-based | Alert + flag for review |
| RADIUS shared secret failure | 3 in 1 min | Alert + block NAS |

### 8.2 Response Procedure

```mermaid
flowchart LR
    DETECT[Detect] --> ANALYZE[Analyze]
    ANALYZE --> CONTAIN[Contain]
    CONTAIN --> ERADICATE[Eradicate]
    ERADICATE --> RECOVER[Recover]
    RECOVER --> LESSONS[Lessons Learned]
```

---

_See also: [02-OWASP-ASVS.md](./02-OWASP-ASVS.md) for detailed OWASP mapping_
_See also: [03-RBAC.md](./03-RBAC.md) for permission system details_
