# OWASP Compliance & Security Architecture

> **Status:** 🟡 In Progress (Self-Assessment)
> **Target Standard:** OWASP ASVS 4.0 Level 2
> **Last Updated:** 2026-12-18

This document details how the **Campus Network Intelligence & Access Platform (CNIAP)** aligns with OWASP security standards, specifically the **OWASP Top 10 (2021)** and **Application Security Verification Standard (ASVS)**.

---

## 🛡️ OWASP Top 10 (2021) Mitigation Strategy

### A01:2021-Broken Access Control
**Risk:** Unauthorized users accessing admin functions or other users' data.
**Mitigation:**
- [x] **RBAC Implementation**: Role-based permissions (`SuperAdmin`, `Admin`, `Operator`) enforced via `PermissionChecker` dependencies.
- [x] **Zero Trust Architecture**: Every API request is validated for a valid JWT and active session state.
- [x] **Resource Ownership**: Users can only access their own data (e.g., `/me` endpoints) unless they have specific override permissions.
- [x] **Default Deny**: All endpoints require authentication by default unless explicitly whitelisted (`/public/*`).

### A02:2021-Cryptographic Failures
**Risk:** Exposure of sensitive data due to weak encryption.
**Mitigation:**
- [x] **Argon2id Hashing**: Passwords stored using Argon2id (state-of-the-art memory-hard function).
- [x] **TLS 1.3**: Production deployment enforces HTTPS via Nginx reverse proxy.
- [x] **Secret Management**: API keys and secrets loaded from environment variables, not hardcoded.
- [x] **Token Encryption**: JWTs signed with `HS256` (or `RS256` in future) with short expiry (15-30 mins).

### A03:2021-Injection
**Risk:** SQL, Command, or Template injection.
**Mitigation:**
- [x] **ORM Usage**: SQLAlchemy/SQLModel used for DB interactions, preventing SQL injection.
- [x] **Sandboxed Templates**: Jinja2 configured with `autoescape=True` and strict sandbox for policy logic.
- [x] **Input Validation**: Pydantic schemas strictly validate all incoming JSON/Form data types and formats.

### A04:2021-Insecure Design
**Risk:** Flaws in logic or architecture.
**Mitigation:**
- [x] **Threat Modeling**: Security considerations integrated into the "Implementation Plan" phase of each feature.
- [x] **Rate Limiting**: `fastapi-limiter` applied to login (brute-force protection) and high-load endpoints.
- [x] **Business Logic**: Critical flows (e.g., payment, disconnect) involve state machine validation.

### A05:2021-Security Misconfiguration
**Risk:** Default passwords, exposed stack traces, or unnecessary features.
**Mitigation:**
- [x] **Prod/Dev Segregation**: `settings.ENVIRONMENT` controls debug output and Swagger UI availability.
- [x] **Docker Hardening**: Minimal base images (Alpine/Slim) used where possible.
- [x] **CORS Policy**: Strict CORS configuration allowing only trusted frontend origins.

### A06:2021-Vulnerable and Outdated Components
**Risk:** Using libraries with known CVEs.
**Mitigation:**
- [x] **Dependency Locking**: `requirements.txt` / `poetry.lock` ensures reproducible builds.
- [x] **Regular Updates**: Periodic review of dependencies (e.g., bumping `fastapi`, `pydantic`).

### A07:2021-Identification and Authentication Failures
**Risk:** Weak authentication allowing account takeover.
**Mitigation:**
- [x] **Account Lockout**: 5 failed attempts locks account for 15 minutes.
- [x] **MFA Support**: TOTP-based 2FA supported for administrative accounts.
- [x] **Session Management**: Server-side session validation (revocable JWTs).
- [x] **Strong Password Policy**: Minimum 12 characters enforced.

### A08:2021-Software and Data Integrity Failures
**Risk:** Code or data tampering.
**Mitigation:**
- [x] **CI/CD**: Automated testing pipeline before deployment.
- [x] **Audit Logs**: Immutable audit logs (`AuditLog` table) for all critical write operations.

### A09:2021-Security Logging and Monitoring Failures
**Risk:** Breaches going undetected.
**Mitigation:**
- [x] **Centralized Audit**: All security events (login, failed auth, sensitive changes) logged to database.
- [x] **Alerting**: System integrates with Zabbix/Email for critical failures (e.g., RAID loss, service down).

### A10:2021-Server-Side Request Forgery (SSRF)
**Risk:** Server fetching malicious internal resources.
**Mitigation:**
- [x] **Strict Outbound**: Backend only communicates with known services (Postgres, Redis, Radius, Zabbix).
- [x] **Input Validation**: URL parameters in API are strictly validated/sanitized.

---

## 📋 ASVS 4.0 Level 2 Checklist (Snapshot)

### V2: Authentication Verification
| ID | Requirement | Status | Implementation |
|----|-------------|--------|----------------|
| 2.1.1 | Verify password security (min 12 chars). | ✅ | Enforced in `auth.py`. |
| 2.1.2 | Verify new password != old password. | ✅ | Checked during logic. |
| 2.2.1 | Verify anti-automation (rate limiting). | ✅ | `fastapi-limiter` on `/login`. |
| 2.3.1 | Verify secure recovery (no hint). | ✅ | Generic error messages. |

### V3: Session Management Verification
| ID | Requirement | Status | Implementation |
|----|-------------|--------|----------------|
| 3.1.1 | Verify session uniqueness. | ✅ | `token_id` (UUID) per session. |
| 3.2.3 | Verify idle timeout. | ✅ | Frontend auto-logout (15m). |
| 3.3.1 | Verify logout invalidates session. | ✅ | `/logout` revokes session DB record. |
| 3.7.1 | Verify secure cookie attributes. | ✅ | `HttpOnly; Secure; SameSite=Lax`. |

### V4: Access Control Verification
| ID | Requirement | Status | Implementation |
|----|-------------|--------|----------------|
| 4.1.1 | Verify enforcement on all requests. | ✅ | Global `Depends(get_current_user)`. |
| 4.1.3 | Verify principle of least privilege. | ✅ | Granular permissions (e.g., `IAM_READ`). |

### V5: Validation, Sanitization and Encoding
| ID | Requirement | Status | Implementation |
|----|-------------|--------|----------------|
| 5.1.1 | Verify input validation. | ✅ | Pydantic strict typing. |
| 5.3.1 | Verify output encoding. | ✅ | React/Next.js auto-escapes HTML. |

---

## 🔒 Zero Trust Network Access (ZTNA)

CNIAP adopts a Zero Trust approach internally:

1.  **Never Trust, Always Verify**:
    *   Internal components (Go Engine -> Backend) authenticate via shared secrets/API keys.
    *   No implicit trust based on IP address (even `localhost`).

2.  **Least Privilege**:
    *   Database users have scoped permissions.
    *   RabbitMQ users are isolated per vhost.

3.  **Assume Breach**:
    *   Sensitive data (Wifi passwords) is encrypted at rest.
    *   Logs are sanitized to prevent credential leakage.

## 📝 Future Improvements (Level 3 Target)

1.  [ ] **Hardware Security Module (HSM)** integration for root keys.
2.  [ ] **Step-up Authentication** for critical actions (e.g., "Re-enter password to delete user").
3.  [ ] **Content Security Policy (CSP)** strict enforcement headers.
