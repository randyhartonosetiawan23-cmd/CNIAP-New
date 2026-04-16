# Fitur: Security Features (Fitur Keamanan)

> **Version**: 2.2.0  
> **Last Updated**: 17 Januari 2026  
> **Status**: ✅ Production Ready  
> **Modul Backend**: `app/core/security/`, `app/domains/audit/`

---

## 1. Overview

### 1.1 Tujuan Bisnis
Security Features menyediakan perlindungan komprehensif untuk sistem CNIAP:
- **Audit Logging**: Pencatatan lengkap semua aktivitas
- **Data Protection**: Enkripsi dan perlindungan data sensitif
- **Access Control**: Kontrol akses granular berbasis kebijakan
- **Threat Detection**: Deteksi dan respons terhadap ancaman
- **Compliance**: Pemenuhan standar keamanan dan regulasi

### 1.2 Kapabilitas Utama
- ✅ Comprehensive audit trail
- ✅ Encryption at rest and in transit
- ✅ RBAC & ABAC access control
- ✅ Security event monitoring
- ✅ Data privacy controls (GDPR-ready)
- ✅ Vulnerability management
- ✅ Incident response workflow
- ✅ Compliance reporting

---

## 2. Arsitektur Keamanan

### 2.1 Security Layers
```
┌─────────────────────────────────────────────────────────────────┐
│                      SECURITY ARCHITECTURE                       │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│   ┌─────────────────────────────────────────────────────────┐   │
│   │                 PERIMETER SECURITY                       │   │
│   │   WAF, DDoS Protection, Rate Limiting, IP Filtering      │   │
│   └─────────────────────────────────────────────────────────┘   │
│                              │                                   │
│   ┌─────────────────────────────────────────────────────────┐   │
│   │                 APPLICATION SECURITY                     │   │
│   │   Input Validation, CSRF, XSS Prevention, CORS          │   │
│   └─────────────────────────────────────────────────────────┘   │
│                              │                                   │
│   ┌─────────────────────────────────────────────────────────┐   │
│   │                 AUTHENTICATION LAYER                     │   │
│   │   JWT, MFA, Session Management, Account Lockout          │   │
│   └─────────────────────────────────────────────────────────┘   │
│                              │                                   │
│   ┌─────────────────────────────────────────────────────────┐   │
│   │                 AUTHORIZATION LAYER                      │   │
│   │   RBAC, ABAC, Permission Checks, Resource Guards         │   │
│   └─────────────────────────────────────────────────────────┘   │
│                              │                                   │
│   ┌─────────────────────────────────────────────────────────┐   │
│   │                 DATA SECURITY                            │   │
│   │   Encryption, Masking, Tokenization, Access Logging      │   │
│   └─────────────────────────────────────────────────────────┘   │
│                              │                                   │
│   ┌─────────────────────────────────────────────────────────┐   │
│   │                 AUDIT & MONITORING                       │   │
│   │   Audit Logs, SIEM Integration, Alerting                 │   │
│   └─────────────────────────────────────────────────────────┘   │
│                                                                  │
└──────────────────────────────────────────────────────────────────┘
```

### 2.2 Security Event Flow
```
┌──────────┐    ┌──────────┐    ┌──────────┐    ┌──────────┐
│  Event   │    │ Security │    │  Audit   │    │  Alert   │
│  Source  │    │ Processor│    │  Store   │    │  Engine  │
└────┬─────┘    └────┬─────┘    └────┬─────┘    └────┬─────┘
     │               │               │               │
     │ Security Event│               │               │
     │──────────────>│               │               │
     │               │               │               │
     │               │ Enrich & Classify             │
     │               │──────────────>│               │
     │               │               │               │
     │               │               │ If Suspicious │
     │               │               │──────────────>│
     │               │               │               │
     │               │               │               │ Alert
```

---

## 3. Audit Logging

### 3.1 Audit Event Structure
```json
{
  "event_id": "550e8400-e29b-41d4-a716-446655440000",
  "timestamp": "2026-01-08T10:30:00.123456Z",
  "event_type": "user.login",
  "category": "authentication",
  "severity": "info",
  "outcome": "success",
  "actor": {
    "user_id": "user-123",
    "username": "john.doe",
    "roles": ["admin"],
    "ip_address": "10.0.1.50",
    "user_agent": "Mozilla/5.0..."
  },
  "target": {
    "type": "session",
    "id": "session-456"
  },
  "context": {
    "method": "password",
    "mfa_used": true,
    "location": "Jakarta, ID"
  },
  "changes": null,
  "trace_id": "abc123def456"
}
```

### 3.2 Audit Categories
| Category | Events | Retention |
| :--- | :--- | :--- |
| `authentication` | login, logout, mfa, password_change | 2 years |
| `authorization` | permission_denied, role_change | 2 years |
| `data_access` | read, create, update, delete | 1 year |
| `configuration` | settings_change, feature_toggle | 2 years |
| `security` | threat_detected, account_lockout | 5 years |
| `system` | startup, shutdown, errors | 90 days |

### 3.3 Audit Implementation
```python
# backend/app/core/security/audit.py

from datetime import datetime
from typing import Optional
import structlog

logger = structlog.get_logger()

class AuditService:
    def __init__(self, db: AsyncSession, event_bus: EventBus):
        self.db = db
        self.event_bus = event_bus
    
    async def log(
        self,
        event_type: str,
        category: str,
        actor: AuditActor,
        target: Optional[AuditTarget] = None,
        outcome: str = "success",
        severity: str = "info",
        context: Optional[dict] = None,
        changes: Optional[dict] = None,
    ):
        """Log an audit event."""
        event = AuditEvent(
            event_type=event_type,
            category=category,
            severity=severity,
            outcome=outcome,
            actor_user_id=actor.user_id,
            actor_username=actor.username,
            actor_ip=actor.ip_address,
            actor_user_agent=actor.user_agent,
            target_type=target.type if target else None,
            target_id=target.id if target else None,
            context=context,
            changes=changes,
            trace_id=get_current_trace_id(),
        )
        
        # Store in database
        await self.db.add(event)
        await self.db.commit()
        
        # Publish for real-time processing
        await self.event_bus.publish("audit.event", event)
        
        # Log for observability
        logger.info(
            "audit_event",
            event_type=event_type,
            outcome=outcome,
            actor=actor.username,
        )
```

### 3.4 API Endpoints
```
GET  /api/v1/audit/events                    # Query audit events
GET  /api/v1/audit/events/{id}               # Get event detail
GET  /api/v1/audit/events/export             # Export to CSV/JSON
GET  /api/v1/audit/summary                   # Audit summary/stats
GET  /api/v1/audit/users/{id}/activity       # User activity log
GET  /api/v1/audit/resources/{type}/{id}     # Resource history
```

---

## 4. Data Protection

### 4.1 Encryption Standards
| Data Type | At Rest | In Transit | Algorithm |
| :--- | :--- | :--- | :--- |
| Passwords | ✅ Hashed | N/A | Argon2id |
| Secrets | ✅ Encrypted | ✅ TLS | AES-256-GCM |
| PII | ✅ Encrypted | ✅ TLS | AES-256-GCM |
| API Keys | ✅ Encrypted | ✅ TLS | AES-256-GCM |
| Session Data | ✅ Encrypted | ✅ TLS | AES-256-GCM |
| Backups | ✅ Encrypted | ✅ TLS | AES-256-GCM |

### 4.2 Field-Level Encryption
```python
# backend/app/core/security/encryption.py

from cryptography.fernet import Fernet
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

class FieldEncryption:
    def __init__(self, master_key: bytes):
        self.fernet = Fernet(self._derive_key(master_key))
    
    def encrypt(self, plaintext: str) -> str:
        """Encrypt a field value."""
        return self.fernet.encrypt(plaintext.encode()).decode()
    
    def decrypt(self, ciphertext: str) -> str:
        """Decrypt a field value."""
        return self.fernet.decrypt(ciphertext.encode()).decode()
    
    @staticmethod
    def _derive_key(master_key: bytes) -> bytes:
        kdf = PBKDF2HMAC(
            algorithm=hashes.SHA256(),
            length=32,
            salt=b'cniap_field_encryption',
            iterations=100000,
        )
        return base64.urlsafe_b64encode(kdf.derive(master_key))
```

### 4.3 Data Masking
```python
class DataMasker:
    """Mask sensitive data for display/logging."""
    
    @staticmethod
    def mask_email(email: str) -> str:
        """j***@example.com"""
        user, domain = email.split('@')
        return f"{user[0]}***@{domain}"
    
    @staticmethod
    def mask_phone(phone: str) -> str:
        """****1234"""
        return f"****{phone[-4:]}"
    
    @staticmethod
    def mask_ip(ip: str) -> str:
        """10.0.*.50"""
        parts = ip.split('.')
        return f"{parts[0]}.{parts[1]}.*.{parts[3]}"
    
    @staticmethod
    def mask_card(number: str) -> str:
        """************1234"""
        return f"{'*' * 12}{number[-4:]}"
```

---

## 5. Access Control

### 5.1 RBAC Implementation
```python
# backend/app/core/security/rbac.py

class RBACService:
    async def check_permission(
        self,
        user: User,
        resource: str,
        action: str,
    ) -> bool:
        """Check if user has permission for resource:action."""
        required_permission = f"{resource}:{action}"
        
        # Get all user permissions (direct + role-based)
        permissions = await self._get_user_permissions(user)
        
        # Check for exact match or wildcard
        return (
            required_permission in permissions or
            f"{resource}:*" in permissions or
            "*:*" in permissions
        )
    
    async def _get_user_permissions(self, user: User) -> set[str]:
        """Get all permissions for user."""
        permissions = set()
        
        # Direct permissions
        for perm in user.permissions:
            permissions.add(perm.name)
        
        # Role-based permissions
        for role in user.roles:
            for perm in role.permissions:
                permissions.add(perm.name)
        
        return permissions
```

### 5.2 Permission Matrix
```
┌─────────────────────────────────────────────────────────────────┐
│                    PERMISSION MATRIX                             │
├───────────┬─────────┬─────────┬─────────┬─────────┬─────────────┤
│ Resource  │ Create  │  Read   │ Update  │ Delete  │  Admin      │
├───────────┼─────────┼─────────┼─────────┼─────────┼─────────────┤
│ users     │ admin   │ staff+  │ admin   │ admin   │ super_admin │
│ roles     │ admin   │ admin   │ admin   │ admin   │ super_admin │
│ devices   │ staff   │ all     │ staff   │ admin   │ admin       │
│ policies  │ admin   │ staff+  │ admin   │ admin   │ super_admin │
│ configs   │ admin   │ admin   │ admin   │ admin   │ super_admin │
│ audit     │ -       │ admin   │ -       │ -       │ super_admin │
│ reports   │ staff   │ all     │ staff   │ staff   │ admin       │
└───────────┴─────────┴─────────┴─────────┴─────────┴─────────────┘
```

### 5.3 ABAC (Attribute-Based Access Control)
```python
class ABACPolicy:
    """Attribute-Based Access Control policy."""
    
    def evaluate(
        self,
        subject: dict,  # User attributes
        resource: dict,  # Resource attributes
        action: str,
        environment: dict  # Context
    ) -> bool:
        """
        Example policy: Staff can only access resources
        in their own department during business hours.
        """
        # Check department match
        if resource.get("department_id") != subject.get("department_id"):
            return False
        
        # Check business hours (for non-admins)
        if "admin" not in subject.get("roles", []):
            hour = environment.get("current_hour", 0)
            if not (9 <= hour <= 17):
                return False
        
        return True
```

---

## 6. Security Monitoring

### 6.1 Security Events
| Event Type | Severity | Auto-Response |
| :--- | :--- | :--- |
| `brute_force_detected` | Critical | Account lockout |
| `impossible_travel` | High | Session invalidation |
| `suspicious_ip` | Medium | MFA requirement |
| `unusual_activity` | Medium | Alert only |
| `privilege_escalation` | Critical | Session kill + alert |
| `data_exfiltration` | Critical | Block + investigate |

### 6.2 Security Alerts
```python
class SecurityAlertService:
    async def process_event(self, event: SecurityEvent):
        """Process security event and trigger alerts."""
        
        # Classify event
        classification = await self.classifier.classify(event)
        
        # Determine response
        if classification.severity == "critical":
            # Immediate auto-response
            await self._auto_respond(event, classification)
            
            # Alert security team immediately
            await self.notify(
                channel=["sms", "slack", "email"],
                priority="immediate",
                event=event
            )
        elif classification.severity == "high":
            await self.notify(
                channel=["slack", "email"],
                priority="high",
                event=event
            )
        else:
            # Log for review
            await self.log_for_review(event)
```

### 6.3 Threat Intelligence
```json
{
  "threat_feeds": [
    {
      "name": "malicious_ips",
      "source": "https://threatfeed.example.com/ips",
      "update_frequency": "hourly",
      "action": "block"
    },
    {
      "name": "tor_exit_nodes",
      "source": "https://check.torproject.org/exit-addresses",
      "update_frequency": "daily",
      "action": "flag"
    }
  ]
}
```

---

## 7. Incident Response

### 7.1 Incident Workflow
```
┌───────────────────────────────────────────────────────────────┐
│                    INCIDENT RESPONSE WORKFLOW                  │
├───────────────────────────────────────────────────────────────┤
│                                                                │
│   1. Detection                                                 │
│      ├─ Automated (AI/rules)                                  │
│      └─ Manual report                                         │
│                                                                │
│   2. Triage                                                    │
│      ├─ Severity classification                               │
│      ├─ Assign responder                                      │
│      └─ Initial containment                                   │
│                                                                │
│   3. Investigation                                             │
│      ├─ Gather evidence                                       │
│      ├─ Root cause analysis                                   │
│      └─ Impact assessment                                     │
│                                                                │
│   4. Containment                                               │
│      ├─ Isolate affected systems                              │
│      ├─ Block threat vectors                                  │
│      └─ Preserve evidence                                     │
│                                                                │
│   5. Eradication                                               │
│      ├─ Remove threat                                         │
│      └─ Patch vulnerabilities                                 │
│                                                                │
│   6. Recovery                                                  │
│      ├─ Restore systems                                       │
│      └─ Verify security                                       │
│                                                                │
│   7. Lessons Learned                                           │
│      ├─ Post-mortem                                           │
│      └─ Update playbooks                                      │
│                                                                │
└───────────────────────────────────────────────────────────────┘
```

### 7.2 Incident API
```
GET    /api/v1/security/incidents                # List incidents
POST   /api/v1/security/incidents                # Report incident
GET    /api/v1/security/incidents/{id}           # Get incident
PUT    /api/v1/security/incidents/{id}/status    # Update status
POST   /api/v1/security/incidents/{id}/assign    # Assign responder
POST   /api/v1/security/incidents/{id}/note      # Add investigation note
GET    /api/v1/security/incidents/{id}/timeline  # Event timeline
```

---

## 8. Privacy Controls

### 8.1 GDPR Compliance Features
| Feature | Implementation |
| :--- | :--- |
| Right to Access | Data export API |
| Right to Rectification | User profile edit |
| Right to Erasure | Account deletion with cascade |
| Right to Portability | JSON/CSV export |
| Consent Management | Consent tracking & audit |
| Data Minimization | Configurable retention |

### 8.2 Privacy API
```
GET  /api/v1/privacy/data-export            # Export user data
POST /api/v1/privacy/deletion-request       # Request data deletion
GET  /api/v1/privacy/consents               # Get consent status
PUT  /api/v1/privacy/consents               # Update consents
GET  /api/v1/privacy/processing-log         # Data processing log
```

### 8.3 Data Retention Policies
```yaml
retention_policies:
  - data_type: audit_logs
    retention_period: 730  # 2 years
    action: archive
    
  - data_type: session_data
    retention_period: 30  # 30 days
    action: delete
    
  - data_type: user_activity
    retention_period: 365  # 1 year
    action: anonymize
    
  - data_type: network_logs
    retention_period: 90  # 90 days
    action: delete
```

---

## 9. Vulnerability Management

### 9.1 Security Scanning
```yaml
security_scans:
  - name: dependency_scan
    tool: "uv audit / pnpm audit"
    frequency: daily
    on_failure: block_deploy
    
  - name: sast
    tool: "bandit / eslint-security"
    frequency: on_commit
    on_failure: warn
    
  - name: container_scan
    tool: "trivy"
    frequency: on_build
    on_failure: block_if_critical
    
  - name: dast
    tool: "zap"
    frequency: weekly
    on_failure: create_ticket
```

### 9.2 Vulnerability Response SLA
| Severity | Response Time | Remediation |
| :--- | :--- | :--- |
| Critical | 4 hours | 24 hours |
| High | 24 hours | 7 days |
| Medium | 7 days | 30 days |
| Low | 30 days | 90 days |

---

## 10. Compliance Reporting

### 10.1 Compliance Frameworks
| Framework | Status | Coverage |
| :--- | :--- | :--- |
| ISO 27001 | Ready | 95% |
| SOC 2 Type II | Ready | 90% |
| GDPR | Compliant | 100% |
| PCI DSS | Partial | 70% |

### 10.2 Compliance Reports
```
GET /api/v1/security/compliance/report?framework=iso27001
GET /api/v1/security/compliance/controls
GET /api/v1/security/compliance/evidence
GET /api/v1/security/compliance/gaps
```

### 10.3 Automated Evidence Collection
```python
class ComplianceEvidenceCollector:
    async def collect_evidence(self, control_id: str) -> Evidence:
        """Collect evidence for compliance control."""
        
        evidence_types = {
            "AC-1": self._collect_access_control_policies,
            "AU-2": self._collect_audit_logs,
            "SC-8": self._collect_encryption_config,
            "IR-4": self._collect_incident_reports,
        }
        
        collector = evidence_types.get(control_id)
        if collector:
            return await collector()
        raise UnknownControlError(control_id)
```

---

## 11. Security Best Practices

### 11.1 Development Security
- ✅ Input validation on all endpoints
- ✅ Parameterized queries (no SQL injection)
- ✅ Output encoding (XSS prevention)
- ✅ CSRF tokens for state-changing operations
- ✅ Security headers (HSTS, CSP, X-Frame-Options)

### 11.2 Operational Security
- ✅ Principle of least privilege
- ✅ Regular access reviews
- ✅ Secrets rotation schedule
- ✅ Security awareness training
- ✅ Incident response drills

### 11.3 Security Headers
```python
# backend/app/core/middleware/security.py

SECURITY_HEADERS = {
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
    "Content-Security-Policy": "default-src 'self'; script-src 'self'",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "X-XSS-Protection": "1; mode=block",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "geolocation=(), camera=(), microphone=()"
}
```

---

## 12. Referensi Terkait

- [[01_Identity_Management]] - User management
- [[02_Authentication_System]] - Authentication
- [[04_Policy_Engine]] - Access policies
- [[13_Observability]] - Security monitoring
- [[12_AI_Anomaly_Detection]] - Threat detection
