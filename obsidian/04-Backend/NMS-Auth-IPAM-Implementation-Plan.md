# NMS Authentication & IPAM Improvement Plan
## Secure SDLC Implementation with OWASP/ASVS/Zero Trust

> **Scope**: NMS Admin Login (AdminUser) + IPAM Module Enhancement
> **NOT in scope**: RADIUS user authentication (hotspot) - that's separate

---

## Executive Summary

### Current State Analysis

#### ✅ Strong Foundation
1. **User Model** (`user.py`):
   - UUID public_id (anti-enumeration)
   - Password hashing, MFA support
   - Brute force protection (lockout)
   - Soft delete, optimistic locking
   - Audit trail (last_login, IP tracking)

2. **Role & Permission** (`role.py`, `auth_types.py`):
   - Granular RBAC with 50+ permissions
   - Critical permission flagging
   - Permission groups for easier assignment
   - Dynamic role definition

3. **IPAM** (`ipam.py`):
   - CIDR validation
   - Gateway/DHCP range validation
   - Security zones
   - VLAN integration
   - Optimistic locking

#### 🔄 Gaps & Improvements Needed

**Authentication (OWASP ASVS V2 & V3)**:
1. ❌ No session management model (tokens stored where?)
2. ❌ No password history (prevent reuse)
3. ❌ No password expiry policy enforcement
4. ❌ No login attempt rate limiting per user/IP
5. ❌ No IP whitelist/blacklist for admin access
6. ❌ MFA recovery codes not implemented
7. ❌ No device fingerprinting for trusted devices

**Audit (OWASP ASVS V7)**:
8. ❌ No comprehensive audit_log table (exists in models/audit.py?)
9. ❌ No login/logout event tracking
10. ❌ No sensitive action logging (password reset, role change)

**IPAM (Network Security)**:
11. ❌ No subnet hierarchy (parent/child supernet)
12. ❌ No overlap detection algorithm
13. ❌ No IP allocation service (auto-assign next free IP)
14. ❌ No reserved IP ranges (infrastructure, DHCP pool separation)
15. ❌ No integration with RADIUS sessions (which user using which IP)
16. ❌ No ARP/MAC tracking integration

---

## Proposed Changes

### Phase 1: Authentication Hardening (OWASP ASVS V2, V3, V8)

#### 1.1. Session Management

##### [NEW] [session.py](file:///home/shin/deploy/campus-nms/backend/app/models/session.py)

```python
class AdminSession(SQLModel, table=True):
    """
    [SECURITY] Admin session tracking for Zero Trust monitoring.
    Complements JWT tokens with server-side validation & revocation.

    ASVS V3.2: Session binding & invalidation
    ASVS V3.3: Token-based session management
    """
    __tablename__ = "admin_sessions"
    __table_args__ = (
        Index("ix_session_user_id", "user_id"),
        Index("ix_session_token_id", "token_id", unique=True),
        Index("ix_session_active", "is_active", "expires_at"),
    )

    id: int | None = Field(default=None, primary_key=True)

    # Session identity
    token_id: str = Field(
        max_length=64,
        unique=True,
        nullable=False,
        description="JWT jti claim for token revocation"
    )

    # User reference
    user_id: int = Field(foreign_key="admin_users.id", nullable=False)

    # Session context
    ip_address: str = Field(max_length=45, nullable=False)
    user_agent: str | None = Field(default=None, max_length=512)

    # Device fingerprint (browser fingerprint for trusted device tracking)
    device_fingerprint: str | None = Field(default=None, max_length=128)
    device_name: str | None = Field(
        default=None,
        max_length=128,
        description="User-friendly device name (e.g., 'Chrome on MacBook')"
    )
    is_trusted_device: bool = Field(default=False)

    # Geolocation (optional, via IP lookup)
    geo_country: str | None = Field(default=None, max_length=2)
    geo_city: str | None = Field(default=None, max_length=128)

    # Session lifecycle
    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(DateTime(timezone=True), server_default=text("now()"))
    )
    expires_at: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False),
        description="Session absolute expiry (enforce server-side)"
    )
    last_activity_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(DateTime(timezone=True), server_default=text("now()"))
    )

    # Status
    is_active: bool = Field(default=True, index=True)
    revoked_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True)
    )
    revoke_reason: str | None = Field(
        default=None,
        max_length=255,
        description="logout, admin_revoke, password_change, suspicious_activity"
    )

    # MFA validation
    mfa_verified: bool = Field(default=False)
    mfa_verified_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True)
    )
```

**Integration**:
- Modify JWT payload to include `jti` (JWT ID) = `token_id`
- On login: Create `AdminSession` record
- On each request: Validate `jti` exists and `is_active=true`
- On logout: Set `is_active=false`, `revoked_at=now()`
- On password change: Revoke all user sessions

---

#### 1.2. Password Policy Enhancement

##### [MODIFY] [user.py](file:///home/shin/deploy/campus-nms/backend/app/models/user.py)

Add password history tracking:

```python
class PasswordHistory(SQLModel, table=True):
    """
    [SECURITY] Password history to prevent reuse.
    ASVS V2.1.8: Password history of at least 24 previous passwords.
    """
    __tablename__ = "password_history"
    __table_args__ = (
        Index("ix_password_history_user", "user_id", "changed_at"),
    )

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="admin_users.id", nullable=False)

    # Hashed password (same algorithm as AdminUser.hashed_password)
    password_hash: str = Field(max_length=255, nullable=False)

    changed_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(DateTime(timezone=True), server_default=text("now()"), index=True)
    )
    changed_by: str | None = Field(
        default=None,
        max_length=64,
        description="admin_self, admin_reset, system_force"
    )
```

**Service Logic**:
```python
# In user_service.py or auth_service.py

async def change_password(
    user_id: int,
    new_password: str,
    session: AsyncSession
) -> None:
    """
    Change password with history check.

    ASVS V2.1.8: Verify password not in last 24 passwords
    """
    user = await get_user_by_id(user_id, session)

    # Check password complexity (ASVS V2.1.1)
    validate_password_strength(new_password)

    # Check password history (last 24)
    history = await session.execute(
        select(PasswordHistory)
        .where(PasswordHistory.user_id == user_id)
        .order_by(PasswordHistory.changed_at.desc())
        .limit(24)
    )
    recent_passwords = history.scalars().all()

    new_hash = hash_password(new_password)

    for old_entry in recent_passwords:
        if verify_password(new_password, old_entry.password_hash):
            raise ValueError("Password sudah pernah digunakan. Pilih password baru.")

    # Save old password to history
    old_password_entry = PasswordHistory(
        user_id=user_id,
        password_hash=user.hashed_password,
        changed_at=user.password_changed_at,
        changed_by="admin_self"
    )
    session.add(old_password_entry)

    # Update user
    user.hashed_password = new_hash
    user.mark_password_changed()
    user.token_version += 1  # Invalidate all existing tokens

    await session.commit()

    # Revoke all active sessions
    await revoke_all_user_sessions(user_id, reason="password_change")
```

---

#### 1.3. Login Security Enhancements

##### [NEW] [auth_attempt.py](file:///home/shin/deploy/campus-nms/backend/app/models/auth_attempt.py)

```python
class AuthAttempt(SQLModel, table=True):
    """
    [SECURITY] Login attempt tracking for brute force detection.
    ASVS V2.2.1: Anti-automation controls
    OWASP A07:2021 - Identification and Authentication Failures
    """
    __tablename__ = "auth_attempts"
    __table_args__ = (
        Index("ix_auth_attempt_username_time", "username", "attempted_at"),
        Index("ix_auth_attempt_ip_time", "ip_address", "attempted_at"),
        Index("ix_auth_attempt_success", "success", "attempted_at"),
    )

    id: int | None = Field(default=None, primary_key=True)

    # Identity (nullable for failed attempts with invalid username)
    username: str | None = Field(default=None, max_length=50, index=True)
    user_id: int | None = Field(default=None, foreign_key="admin_users.id")

    # Request context
    ip_address: str = Field(max_length=45, nullable=False, index=True)
    user_agent: str | None = Field(default=None, max_length=512)

    # Result
    success: bool = Field(nullable=False, index=True)
    failure_reason: str | None = Field(
        default=None,
        max_length=128,
        description="invalid_credentials, account_locked, mfa_failed, ip_blocked"
    )

    # MFA
    mfa_required: bool = Field(default=False)
    mfa_success: bool | None = Field(default=None)

    # Timing
    attempted_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(DateTime(timezone=True), server_default=text("now()"), index=True)
    )

    # Risk scoring
    risk_score: int = Field(
        default=0,
        ge=0,
        le=100,
        description="Calculated risk based on IP, time, velocity"
    )
```

**Anti-Brute Force Logic**:
```python
# In auth_service.py

async def check_rate_limit(
    username: str,
    ip_address: str,
    session: AsyncSession
) -> None:
    """
    ASVS V2.2.1: Rate limiting on authentication attempts.

    Rules:
    - Max 5 failed attempts per username in 15 minutes
    - Max 10 failed attempts per IP in 15 minutes
    - Progressive delay (exponential backoff)
    """
    threshold_time = utcnow() - timedelta(minutes=15)

    # Check per username
    username_failures = await session.execute(
        select(func.count(AuthAttempt.id))
        .where(
            AuthAttempt.username == username,
            AuthAttempt.success == False,
            AuthAttempt.attempted_at > threshold_time
        )
    )
    username_fail_count = username_failures.scalar() or 0

    if username_fail_count >= 5:
        raise HTTPException(
            status_code=429,
            detail=f"Terlalu banyak percobaan login gagal. Coba lagi dalam {15 - ((utcnow() - threshold_time).seconds // 60)} menit."
        )

    # Check per IP
    ip_failures = await session.execute(
        select(func.count(AuthAttempt.id))
        .where(
            AuthAttempt.ip_address == ip_address,
            AuthAttempt.success == False,
            AuthAttempt.attempted_at > threshold_time
        )
    )
    ip_fail_count = ip_failures.scalar() or 0

    if ip_fail_count >= 10:
        raise HTTPException(
            status_code=429,
            detail="Terlalu banyak percobaan login dari IP ini."
        )
```

---

#### 1.4. IP Access Control (Zero Trust)

##### [NEW] [ip_access.py](file:///home/shin/deploy/campus-nms/backend/app/models/ip_access.py)

```python
class IPAccessControl(SQLModel, table=True):
    """
    [ZERO TRUST] IP-based access control for admin panel.
    ASVS V2.8.1: Additional authentication for high-value transactions.
    """
    __tablename__ = "ip_access_controls"
    __table_args__ = (
        Index("ix_ip_access_ip", "ip_address"),
        Index("ix_ip_access_active", "is_active", "rule_type"),
    )

    id: int | None = Field(default=None, primary_key=True)

    # IP or CIDR range
    ip_address: str = Field(
        max_length=45,
        nullable=False,
        description="Single IP or CIDR (e.g., 10.0.0.0/24)"
    )

    rule_type: str = Field(
        max_length=16,
        nullable=False,
        description="whitelist, blacklist"
    )

    # Optional: Role-specific whitelist
    # E.g., SUPER_ADMIN only from campus network
    applies_to_role: str | None = Field(
        default=None,
        max_length=50,
        description="If set, rule only applies to this admin role"
    )

    description: str | None = Field(default=None, max_length=255)

    is_active: bool = Field(default=True, index=True)

    # Audit
    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(DateTime(timezone=True), server_default=text("now()"))
    )
    created_by: str | None = Field(default=None, max_length=64)
```

**Middleware Integration**:
```python
# In middleware/ip_access.py

async def check_ip_access(
    ip: str,
    user_role: str,
    session: AsyncSession
) -> None:
    """Check if IP is allowed for this role."""
    # Check blacklist first
    blacklist = await session.execute(
        select(IPAccessControl)
        .where(
            IPAccessControl.rule_type == "blacklist",
            IPAccessControl.is_active == True
        )
    )
    for rule in blacklist.scalars():
        if ip_in_range(ip, rule.ip_address):
            raise HTTPException(403, "Access denied from this IP")

    # Check whitelist (if configured for this role)
    whitelist = await session.execute(
        select(IPAccessControl)
        .where(
            IPAccessControl.rule_type == "whitelist",
            or_(
                IPAccessControl.applies_to_role == user_role,
                IPAccessControl.applies_to_role.is_(None)
            ),
            IPAccessControl.is_active == True
        )
    )
    whitelist_rules = whitelist.scalars().all()

    if whitelist_rules:
        # If whitelist exists, IP must match
        allowed = any(ip_in_range(ip, rule.ip_address) for rule in whitelist_rules)
        if not allowed:
            raise HTTPException(403, "IP not whitelisted for admin access")
```

---

### Phase 2: Audit Logging (OWASP ASVS V7)

#### 2.1. Comprehensive Audit Log

Check if `models/audit.py` exists. If not, create:

##### [NEW/MODIFY] [audit.py](file:///home/shin/deploy/campus-nms/backend/app/models/audit.py)

```python
class AuditLog(SQLModel, table=True):
    """
    [COMPLIANCE] Comprehensive audit trail.
    ASVS V7.1: Security logging
    ASVS V7.2: Log processing
    OWASP A09:2021 - Security Logging and Monitoring Failures
    """
    __tablename__ = "audit_logs"
    __table_args__ = (
        Index("ix_audit_user_time", "user_id", "timestamp"),
        Index("ix_audit_action_time", "action", "timestamp"),
        Index("ix_audit_entity", "entity_type", "entity_id"),
    )

    id: int | None = Field(default=None, primary_key=True)

    # Who
    user_id: int | None = Field(
        default=None,
        foreign_key="admin_users.id",
        description="NULL for system actions"
    )
    username: str | None = Field(default=None, max_length=50)

    # What
    action: str = Field(
        max_length=64,
        nullable=False,
        description="user.login, user.logout, user.password_change, role.assign, nas.create, etc."
    )
    entity_type: str | None = Field(
        default=None,
        max_length=64,
        description="AdminUser, Role, Nas, Subnet, etc."
    )
    entity_id: str | None = Field(
        default=None,
        max_length=128,
        description="ID of affected entity (can be UUID, int, etc.)"
    )

    # Context
    ip_address: str | None = Field(default=None, max_length=45)
    user_agent: str | None = Field(default=None, max_length=512)

    # Details (JSONB for flexibility)
    details: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(JSONB, nullable=False, server_default=text("'{}'::jsonb")),
        description="Action-specific details (changes, parameters, etc.)"
    )

    # Result
    success: bool = Field(nullable=False)
    error_message: str | None = Field(default=None, max_length=512)

    # Severity (for alerting)
    severity: str = Field(
        max_length=16,
        default="info",
        description="debug, info, warning, error, critical"
    )

    # Timing
    timestamp: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(DateTime(timezone=True), server_default=text("now()"), index=True, nullable=False)
    )
```

**Usage Example**:
```python
# In any service that modifies data

async def create_nas(
    nas_data: NasCreate,
    current_user: AdminUser,
    session: AsyncSession
) -> Nas:
    """Create NAS with audit trail."""
    nas = Nas(**nas_data.dict())
    session.add(nas)
    await session.flush()  # Get ID

    # Log the action
    audit_entry = AuditLog(
        user_id=current_user.id,
        username=current_user.username,
        action="nas.create",
        entity_type="Nas",
        entity_id=str(nas.id),
        ip_address=get_client_ip(),  # From request context
        details={
            "nasname": nas.nasname,
            "type": nas.type_,
            "site_id": nas.site_id,
        },
        success=True,
        severity="info"
    )
    session.add(audit_entry)

    await session.commit()
    return nas
```

---

### Phase 3: IPAM Enhancements

#### 3.1. Subnet Hierarchy & Overlap Detection

##### [MODIFY] [ipam.py](file:///home/shin/deploy/campus-nms/backend/app/models/ipam.py)

Add parent-child relationship to Subnet:

```python
class Subnet(SQLModel, table=True):
    # ... existing fields ...

    # NEW: Hierarchy support
    parent_subnet_id: int | None = Field(
        default=None,
        foreign_key="ipam_subnets.id",
        nullable=True,
        description="Parent supernet (for hierarchy like 10.0.0.0/8 > 10.1.0.0/16)"
    )

    # NEW: VRF support (Virtual Routing and Forwarding)
    vrf_id: int | None = Field(
        default=None,
        foreign_key="ipam_vrfs.id",
        nullable=True,
        description="VRF isolation - overlapping IPs allowed in different VRFs"
    )

    # Relationships
    parent_subnet: "Subnet | None" = Relationship(
        back_populates="child_subnets",
        sa_relationship_kwargs={
            "remote_side": "Subnet.id",
            "foreign_keys": "[Subnet.parent_subnet_id]"
        }
    )
    child_subnets: list["Subnet"] = Relationship(
        back_populates="parent_subnet"
    )
```

##### [NEW] VRF Model

```python
class VRF(SQLModel, table=True):
    """
    [IPAM] Virtual Routing and Forwarding instances.
    Allows IP address overlap in different VRFs.
    """
    __tablename__ = "ipam_vrfs"
    __table_args__ = (
        UniqueConstraint("name", name="uq_vrf_name"),
    )

    id: int | None = Field(default=None, primary_key=True)

    name: str = Field(max_length=64, nullable=False, unique=True)
    rd: str | None = Field(
        default=None,
        max_length=32,
        description="Route Distinguisher (e.g., 65000:1)"
    )
    description: str | None = Field(default=None, max_length=255)

    is_default: bool = Field(
        default=False,
        description="Default VRF (like global routing table)"
    )

    # Audit
    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(DateTime(timezone=True), server_default=text("now()"))
    )
    # ... other audit fields

    # Relationships
    subnets: list[Subnet] = Relationship(back_populates="vrf")
```

##### [NEW] Reserved IP Ranges

```python
class IPRange(SQLModel, table=True):
    """
    [IPAM] Reserved IP ranges within a subnet.
    E.g., DHCP pool, infrastructure, VPN, etc.
    """
    __tablename__ = "ipam_ip_ranges"
    __table_args__ = (
        Index("ix_ip_range_subnet", "subnet_id"),
    )

    id: int | None = Field(default=None, primary_key=True)

    subnet_id: int = Field(foreign_key="ipam_subnets.id", nullable=False)

    start_ip: str = Field(
        sa_column=Column(INET, nullable=False),
        description="Start IP of range"
    )
    end_ip: str = Field(
        sa_column=Column(INET, nullable=False),
        description="End IP of range (inclusive)"
    )

    purpose: str = Field(
        max_length=32,
        nullable=False,
        description="dhcp_pool, infrastructure, vpn, reserved, quarantine"
    )

    description: str | None = Field(default=None, max_length=255)

    is_active: bool = Field(default=True)

    # Audit
    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(DateTime(timezone=True), server_default=text("now()"))
    )
    # ...

    # Relationship
    subnet: Subnet = Relationship(back_populates="ip_ranges")
```

Update Subnet model:
```python
class Subnet(SQLModel, table=True):
    # ... existing ...
    ip_ranges: list[IPRange] = Relationship(back_populates="subnet")
```

---

#### 3.2. Overlap Detection Service

##### [NEW] [services/ipam_service.py](file:///home/shin/deploy/campus-nms/backend/app/services/ipam_service.py)

```python
async def check_subnet_overlap(
    cidr: str,
    vrf_id: int | None,
    exclude_subnet_id: int | None,
    session: AsyncSession
) -> bool:
    """
    Check if subnet overlaps with existing subnets in same VRF.

    Returns: True if overlap detected, False if safe
    """
    new_network = ipaddress.ip_network(cidr, strict=False)

    # Get all subnets in same VRF
    query = select(Subnet).where(
        Subnet.is_deleted == False
    )

    if vrf_id:
        query = query.where(Subnet.vrf_id == vrf_id)
    else:
        # NULL VRF (default/global routing table)
        query = query.where(Subnet.vrf_id.is_(None))

    if exclude_subnet_id:
        query = query.where(Subnet.id != exclude_subnet_id)

    result = await session.execute(query)
    existing_subnets = result.scalars().all()

    for subnet in existing_subnets:
        existing_network = ipaddress.ip_network(subnet.cidr, strict=False)

        # Check overlap: A overlaps B if A contains B or B contains A
        if new_network.overlaps(existing_network):
            logger.warning(
                "subnet_overlap_detected",
                new_cidr=cidr,
                existing_cidr=subnet.cidr,
                existing_id=subnet.id
            )
            return True

    return False


async def allocate_next_ip(
    subnet_id: int,
    purpose: str,
    device_id: int | None,
    session: AsyncSession
) -> IPAddress:
    """
    Allocate next available IP from subnet.

    Algorithm:
    1. Get subnet network range
    2. Exclude network, broadcast, gateway
    3. Exclude reserved ranges (DHCP, infrastructure)
    4. Find first IP not in ipam_addresses
    """
    # Get subnet
    subnet = await session.get(Subnet, subnet_id)
    if not subnet:
        raise ValueError(f"Subnet {subnet_id} not found")

    network = ipaddress.ip_network(subnet.cidr, strict=False)

    # Build exclusion list
    excluded_ips = set()

    # Exclude network & broadcast (IPv4)
    if network.version == 4:
        excluded_ips.add(network.network_address)
        excluded_ips.add(network.broadcast_address)

    # Exclude gateway
    if subnet.gateway:
        excluded_ips.add(ipaddress.ip_address(subnet.gateway))

    # Exclude reserved ranges
    ranges_result = await session.execute(
        select(IPRange).where(
            IPRange.subnet_id == subnet_id,
            IPRange.is_active == True
        )
    )
    reserved_ranges = ranges_result.scalars().all()

    for ip_range in reserved_ranges:
        start = ipaddress.ip_address(ip_range.start_ip)
        end = ipaddress.ip_address(ip_range.end_ip)

        # Add all IPs in range to exclusion
        current = start
        while current <= end:
            excluded_ips.add(current)
            current = ipaddress.ip_address(int(current) + 1)

    # Get already allocated IPs
    allocated_result = await session.execute(
        select(IPAddress.address).where(
            IPAddress.subnet_id == subnet_id
        )
    )
    allocated_ips = {ipaddress.ip_address(row[0]) for row in allocated_result.all()}

    excluded_ips.update(allocated_ips)

    # Find first available
    for ip in network.hosts():
        if ip not in excluded_ips:
            # Allocate this IP
            new_ip = IPAddress(
                subnet_id=subnet_id,
                address=str(ip),
                status=IPAddressStatus.RESERVED if purpose == "infrastructure" else IPAddressStatus.ACTIVE,
                description=f"Auto-allocated for {purpose}",
                device_id=device_id
            )
            session.add(new_ip)
            await session.commit()
            await session.refresh(new_ip)

            logger.info("ip_allocated", ip=str(ip), subnet=subnet.cidr, purpose=purpose)
            return new_ip

    # No available IPs
    raise ValueError(f"No available IPs in subnet {subnet.cidr}")
```

---

## Verification Plan

### Phase 1: Authentication Testing

**Automated Tests**:
```bash
# Test session management
pytest tests/services/test_auth_service.py::test_session_creation -v
pytest tests/services/test_auth_service.py::test_session_revocation -v

# Test password policy
pytest tests/services/test_user_service.py::test_password_history -v
pytest tests/services/test_user_service.py::test_password_complexity -v

# Test rate limiting
pytest tests/api/test_auth.py::test_brute_force_protection -v

# Test IP access control
pytest tests/middleware/test_ip_access.py -v
```

**Manual Testing**:
1. Login as admin → verify session created in DB
2. Login from blocked IP → verify 403 error
3. Try 6 failed logins → verify account locked
4. Change password → verify old sessions revoked
5. Try reusing old password → verify rejected

**Security Validation**:
- [ ] All endpoints require valid JWT + active session
- [ ] MFA enforced for SUPER_ADMIN role
- [ ] Password meets ASVS requirements (min 12 chars, complexity)
- [ ] Sessions expire after absolute timeout
- [ ] Failed login attempts logged

---

### Phase 2: Audit Log Testing

**Automated Tests**:
```bash
pytest tests/models/test_audit.py -v
pytest tests/services/test_audit_service.py -v
```

**Manual Verification**:
1. Create NAS → check `audit_logs` has entry
2. Change user role → check audit details contain old & new role
3. Failed login → check auth_attempts table
4. Query audit log API → verify filtering works

**Compliance Check**:
- [ ] All sensitive actions logged (CRUD on users, roles, NAS)
- [ ] Logs include who, what, when, where (IP)
- [ ] Logs immutable (no UPDATE/DELETE on audit_logs)
- [ ] Log retention policy defined (@6-12 months)

---

### Phase 3: IPAM Testing

**Automated Tests**:
```bash
# Overlap detection
pytest tests/services/test_ipam_service.py::test_subnet_overlap -v

# IP allocation
pytest tests/services/test_ipam_service.py::test_allocate_next_ip -v

# Reserved ranges
pytest tests/services/test_ipam_service.py::test_reserved_ranges -v
```

**Manual Testing**:
1. Create subnet 10.1.0.0/24
2. Try create overlapping 10.1.0.0/25 in same VRF → verify error
3. Create 10.1.0.0/25 in different VRF → verify allowed
4. Allocate IP → verify next free IP assigned (skipping gateway, DHCP pool)
5. Create parent 10.0.0.0/16 with child 10.1.0.0/24 → verify hierarchy

**Integration Test**:
```python
# Link RADIUS session to IPAM
async def test_radius_ipam_integration():
    """
    When user authenticates via RADIUS:
    1. IP from radacct.framedipaddress
    2. Find subnet containing this IP
    3. Update IPAddress record with username, last_seen
    """
    # ... test implementation
```

---

## Security Mapping

### OWASP Top 10 2021

| OWASP | Risk | Mitigation in Plan |
|-------|------|-------------------|
| A01 Broken Access Control | RBAC bypass | Granular permissions, session validation, IP whitelist |
| A02 Cryptographic Failures | Weak hashing | Bcrypt/Argon2, TLS enforced, secrets encrypted |
| A03 Injection | SQL injection | SQLAlchemy ORM, Pydantic validation |
| A04 Insecure Design | Missing security controls | Zero Trust principles, audit logging |
| A05 Security Misconfiguration | Defaults exposed | Secure defaults, environment-based config |
| A06 Vulnerable Components | Outdated libs | Dependabot, regular updates |
| A07 Auth Failures | Weak passwords, no MFA | Password policy, MFA, rate limiting |
| A08 Data Integrity Failures | No integrity checks | Optimistic locking, audit trail |
| A09 Logging Failures | No logs | Comprehensive audit_logs, auth_attempts |
| A10 SSRF | API abuse | Input validation, internal API restrictions |

### OWASP ASVS 4.0 Coverage

| ASVS Section | Requirement | Implementation |
|--------------|-------------|----------------|
| V2.1 Password Security | Strong passwords, history | PasswordHistory, complexity validation |
| V2.2 General Authenticator | Rate limiting, MFA | AuthAttempt rate check, MFA support |
| V2.8 Additional Auth | IP restrictions | IPAccessControl whitelist/blacklist |
| V3.2 Session Binding | Session validation | AdminSession with jti, device fingerprint |
| V3.3 Session Logout | Secure logout | Session revocation, token invalidation |
| V7.1 Log Content | Security events | AuditLog with action, user, IP, details |
| V7.2 Log Processing | Integrity, retention | Immutable logs, TimescaleDB for long retention |

---

## Implementation Timeline

| Phase | Duration | Deliverable |
|-------|----------|-------------|
| 1.1 Session Management | 2 days | AdminSession model, JWT integration |
| 1.2 Password Policy | 1 day | PasswordHistory, change_password service |
| 1.3 Login Security | 2 days | AuthAttempt, rate limiting middleware |
| 1.4 IP Access Control | 1 day | IPAccessControl, check middleware |
| 2.1 Audit Logging | 2 days | AuditLog model, logging helpers |
| 3.1 IPAM Hierarchy | 2 days | VRF, IPRange, parent/child subnets |
| 3.2 IP Allocation | 2 days | Overlap detection, allocate_next_ip service |
| Testing & Documentation | 3 days | All tests, API docs, security guide |
| **Total** | **15 days** | **Production-ready NMS Auth + IPAM** |

---

## Next Steps

1. **Review this plan** - Approve or request changes
2. **Create database migrations** - For new tables
3. **Implement Phase 1** - Authentication hardening (highest priority)
4. **Security audit** - Penetration testing after implementation
5. **Update API documentation** - Swagger/OpenAPI specs

---

*Plan Version: 1.0*
*Created: 2025-12-09*
*OWASP ASVS Level: 2 (Standard)*
*Target: Production-grade NMS authentication & IPAM*
