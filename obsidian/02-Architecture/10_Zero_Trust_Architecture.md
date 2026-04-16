# Zero Trust Architecture - Implementasi CNIAP

> **Version**: 2.2.0  
> **Last Updated**: 17 Januari 2026  
> **Status**: ✅ Production Ready  
> **Standar**: NIST SP 800-207, CISA Zero Trust Maturity Model  
> **Implementation Level**: Level 2 (Advanced)

---

## 1. Prinsip Zero Trust

### 1.1 Definisi
**"Never Trust, Always Verify"**

Zero Trust adalah model keamanan yang:
- Tidak mempercayai entitas mana pun secara default
- Memverifikasi setiap akses, setiap waktu
- Mengasumsikan breach sudah terjadi
- Menerapkan prinsip least privilege

### 1.2 Pilar Zero Trust (CISA)
| Pilar | Deskripsi | Status CNIAP |
| :--- | :--- | :--- |
| **Identity** | Verifikasi identitas pengguna & device | ✅ Implemented |
| **Device** | Validasi kesehatan & postur device | 🔄 Partial |
| **Network** | Segmentasi mikro, enkripsi | ✅ Implemented |
| **Application** | Autentikasi aplikasi, secure coding | ✅ Implemented |
| **Data** | Enkripsi, klasifikasi, DLP | 🔄 Partial |

---

## 2. Trust Boundaries

### 2.1 Diagram Trust Zones
```
┌──────────────────────────────────────────────────────────────────┐
│                    UNTRUSTED ZONE (Internet)                      │
│                                                                   │
│   ┌─────────────┐         ┌─────────────┐                        │
│   │ End Users   │         │ Attackers   │                        │
│   │ (Remote)    │         │             │                        │
│   └──────┬──────┘         └─────────────┘                        │
│          │                                                        │
└──────────┼────────────────────────────────────────────────────────┘
           │ HTTPS (TLS 1.3)
           ▼
┌──────────────────────────────────────────────────────────────────┐
│                    DMZ ZONE (Edge Security)                       │
│                                                                   │
│   ┌─────────────────────────────────────────────────────────┐    │
│   │                 Nginx Reverse Proxy                      │    │
│   │  - TLS Termination     - Rate Limiting                   │    │
│   │  - WAF Rules           - Request Filtering               │    │
│   └─────────────────────────────┬───────────────────────────┘    │
│                                 │                                 │
└─────────────────────────────────┼─────────────────────────────────┘
                                  │ Internal HTTPS
                                  ▼
┌──────────────────────────────────────────────────────────────────┐
│                 APPLICATION ZONE (Verified Access)                │
│                                                                   │
│   ┌─────────────┐    ┌─────────────┐    ┌─────────────┐         │
│   │  Frontend   │───▶│   Backend   │───▶│  Go Engine  │         │
│   │  (Next.js)  │    │  (FastAPI)  │    │             │         │
│   └─────────────┘    └──────┬──────┘    └─────────────┘         │
│                             │                                     │
│   Every request validated:  │                                     │
│   - JWT Token               │                                     │
│   - User Identity           │                                     │
│   - Permission Check        │                                     │
│   - Resource Ownership      │                                     │
│                             │                                     │
└─────────────────────────────┼─────────────────────────────────────┘
                              │ Encrypted connection
                              ▼
┌──────────────────────────────────────────────────────────────────┐
│                    DATA ZONE (Highly Restricted)                  │
│                                                                   │
│   ┌─────────────┐    ┌─────────────┐    ┌─────────────┐         │
│   │ PostgreSQL  │    │    Redis    │    │  RabbitMQ   │         │
│   │             │    │             │    │             │         │
│   └─────────────┘    └─────────────┘    └─────────────┘         │
│                                                                   │
│   Access Rules:                                                   │
│   - No direct external access                                     │
│   - Credentials rotated periodically                              │
│   - All queries logged                                            │
│                                                                   │
└──────────────────────────────────────────────────────────────────┘
```

---

## 3. Implementasi per Layer

### 3.1 Identity Verification
Setiap request WAJIB melewati verifikasi identitas.

```python
# api/deps.py - Identity Verification
async def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: AsyncSession = Depends(get_db)
) -> User:
    # 1. Decode JWT
    payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    
    # 2. Validate token not revoked
    if await redis.get(f"revoked:{payload['jti']}"):
        raise InvalidTokenError("Token has been revoked")
    
    # 3. Get fresh user data (don't trust token claims alone)
    user = await db.get(User, payload["sub"])
    
    # 4. Verify user still active
    if not user or not user.is_active:
        raise InvalidTokenError("User inactive or deleted")
    
    return user
```

### 3.2 Permission Verification
Setelah identitas valid, verifikasi izin untuk aksi spesifik.

```python
# core/security.py - Permission Check
def require_permission(required: str):
    async def checker(user: User = Depends(get_current_user)):
        # Get all user permissions (from roles)
        user_permissions = await get_user_permissions(user.id)
        
        # Check if required permission is granted
        if required not in user_permissions and "*:*" not in user_permissions:
            await audit_log("permission_denied", user=user, permission=required)
            raise PermissionDeniedError(f"Missing permission: {required}")
        
        return user
    return Depends(checker)
```

### 3.3 Resource Ownership Verification (ScopeGuard)
```python
# core/scope_guard.py
class ScopeGuard:
    @staticmethod
    def verify_ownership(user: User, resource_owner_id: int, admin_bypass_level: int = 10):
        """
        Verifikasi bahwa user adalah pemilik resource,
        ATAU memiliki role admin yang cukup tinggi.
        """
        # Direct ownership
        if user.id == resource_owner_id:
            return True
        
        # Admin bypass
        user_level = min(role.level for role in user.roles) if user.roles else 100
        if user_level <= admin_bypass_level:
            return True
        
        raise PermissionDeniedError("You are not the owner of this resource")
```

### 3.4 Network Micro-segmentation
```yaml
# docker-compose.yml - Network Isolation
networks:
  # Public-facing (DMZ)
  frontend_net:
    driver: bridge
  
  # Application tier (internal)
  app_net:
    driver: bridge
    internal: false
  
  # Data tier (NO internet access)
  data_net:
    driver: bridge
    internal: true  # Cannot reach internet

services:
  nginx:
    networks: [frontend_net, app_net]
  
  backend:
    networks: [app_net, data_net]  # Can talk to DB
  
  database:
    networks: [data_net]  # Isolated from internet
```

---

## 4. Continuous Verification

### 4.1 Session Revalidation
Token validity tidak cukup. Session di-revalidate secara periodik.

```python
# Middleware untuk continuous verification
class SessionRevalidationMiddleware:
    async def __call__(self, request, call_next):
        user = get_user_from_request(request)
        
        if user:
            # Check if user still valid setiap 5 menit
            last_check = await redis.get(f"user_valid:{user.id}")
            if not last_check or time.time() - float(last_check) > 300:
                # Re-fetch user from database
                db_user = await db.get(User, user.id)
                if not db_user or not db_user.is_active:
                    raise InvalidSessionError("User no longer valid")
                
                await redis.set(f"user_valid:{user.id}", time.time(), ex=300)
        
        return await call_next(request)
```

### 4.2 Audit Everything
Setiap akses dicatat untuk forensik.

```python
# Audit log untuk setiap request sensitif
await audit_log.create(
    action="resource.access",
    actor_id=user.id,
    actor_ip=request.client.host,
    resource_type="device",
    resource_id=device_id,
    status="success",
    details={
        "method": request.method,
        "path": request.url.path,
        "user_agent": request.headers.get("user-agent")
    }
)
```

---

## 5. Zero Trust Checklist

### 5.1 Per-Request Verification
- [x] JWT token validation
- [x] Token revocation check
- [x] User active status check
- [x] Permission verification
- [x] Resource ownership check
- [x] Rate limiting applied
- [x] Request logged

### 5.2 Network Security
- [x] TLS 1.3 for all connections
- [x] Network segmentation (DMZ, App, Data)
- [x] Internal services not exposed
- [x] Database no external access
- [x] Secrets in environment/vault

### 5.3 Data Protection
- [x] Passwords hashed (Argon2id)
- [x] PII encrypted at rest
- [x] Audit logs immutable
- [ ] Data classification labels (Future)
- [ ] DLP policies (Future)

---

## 6. Maturity Roadmap

| Phase | Focus | Target |
| :--- | :--- | :--- |
| **Current (L2)** | Identity, Network, Basic Device | Q1 2026 |
| **Phase 2 (L3)** | Advanced Device Posture, Data Classification | Q3 2026 |
| **Phase 3 (L4)** | Automated Response, Full SIEM Integration | Q1 2027 |

---

## 7. References

*   [NIST SP 800-207: Zero Trust Architecture](https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-207.pdf)
*   [CISA Zero Trust Maturity Model](https://www.cisa.gov/zero-trust-maturity-model)
*   [Google BeyondCorp](https://cloud.google.com/beyondcorp)
