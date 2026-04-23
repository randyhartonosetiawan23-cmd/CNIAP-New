# CNIAP Hotspot - Database Schema & Integration (Updated)

> **Updated**: Database schema disesuaikan dengan struktur RADIUS yang sudah ada, dengan penambahan user group berbasis email domain.

---

## 1. Database Schema Overview

### 1.1. Existing RADIUS Tables (Already in `models/radius.py`)

Kita akan gunakan table standar FreeRADIUS yang sudah ada:

```python
# AUTH & REPLY (Standard FreeRADIUS)
radcheck          # User credentials & personal checks
radreply          # User personal reply attributes
radusergroup      # User to group mapping
radgroupcheck     # Group level checks
radgroupreply     # Group level reply attributes

# ACCOUNTING
radacct           # Session logs (traffic, duration)
radpostauth       # Auth attempts (success/reject)

# INFRASTRUCTURE
nas               # Network Access Servers (APs, Controllers)

# PROFILING (NMS Abstraction)
radius_profiles           # High-level profile definitions (Added: mikrotik_address_list, mikrotik_group, session_timeout)
radius_profile_attributes # Profile attributes
radius_bandwidth_profiles # Bandwidth limits (Added: max_data_mb)

# AUDIT & CONTROL
coa_audit                 # Track CoA (Change of Authorization) requests (Added: latency_ms)
```

### 1.2. New Tables for Hotspot (to be created)

#### A. User Identity & OAuth

```python
class UserOAuthIdentity(SQLModel, table=True):
    """
    [HOTSPOT] OAuth Identity Mapping (Google, Microsoft, etc.)
    Links external OAuth identities to campus users.
    """
    __tablename__ = "user_oauth_identities"
    __table_args__ = (
        UniqueConstraint("provider", "subject", name="uq_oauth_provider_subject"),
        Index("ix_oauth_email", "email"),
        Index("ix_oauth_user_id", "user_id"),
    )

    id: int | None = Field(default=None, primary_key=True)

    # OAuth Provider Info
    provider: str = Field(max_length=32, nullable=False)  # "google", "microsoft"
    subject: str = Field(max_length=255, nullable=False)  # OAuth "sub" claim (unique per provider)

    # User Info from OAuth
    email: str = Field(max_length=255, nullable=False, index=True)
    email_verified: bool = Field(default=False)

    # Google Workspace specific
    hd: str | None = Field(default=None, max_length=128)  # Hosted domain (politala.ac.id)
    picture_url: str | None = Field(default=None, max_length=512)

    # Link to RADIUS username
    # Format: {email} atau {sanitized_email} atau {google_id}
    username: str = Field(max_length=64, nullable=False, index=True)

    # User profile info
    full_name: str | None = Field(default=None, max_length=128)
    given_name: str | None = Field(default=None, max_length=64)
    family_name: str | None = Field(default=None, max_length=64)

    # Campus Classification (derived from email domain)
    user_type: str = Field(
        max_length=32,
        nullable=False,
        index=True,
        description="mahasiswa, dosen, staff, guest"
    )

    # Auto-assigned group based on email
    auto_group: str = Field(
        max_length=64,
        nullable=False,
        description="Auto-assigned RADIUS group (politala-staff, politala-mahasiswa, external-guest)"
    )

    # Security & Audit
    last_login_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True)
    )
    last_login_ip: str | None = Field(default=None, max_length=45)
    last_login_ua: str | None = Field(default=None, max_length=512)  # User-Agent

    # Risk scoring
    risk_score: int = Field(default=0, ge=0, le=100)
    last_risk_update: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True)
    )

    # Account status
    is_active: bool = Field(default=True)
    is_suspended: bool = Field(default=False)
    suspension_reason: str | None = Field(default=None, max_length=255)

    # Audit
    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(DateTime(timezone=True), server_default=text("now()"), index=True)
    )
    updated_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), onupdate=text("now()"))
    )

    # JSONB for additional OAuth claims
    oauth_claims: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    )
```

**Mapping Logic**:
```python
# Email-based group assignment
def assign_auto_group(email: str, hd: str | None) -> tuple[str, str]:
    """
    Returns: (user_type, auto_group)

    Examples:
    - user@politala.ac.id → ("staff", "politala-staff")
    - student@mhs.politala.ac.id → ("mahasiswa", "politala-mahasiswa")
    - external@gmail.com → ("guest", "external-guest")
    """
    if hd == "politala.ac.id":
        # Staff/Dosen domain
        return ("staff", "politala-staff")
    elif hd == "mhs.politala.ac.id":
        # Mahasiswa domain
        return ("mahasiswa", "politala-mahasiswa")
    elif "@politala.ac.id" in email:
        # Legacy email format
        return ("staff", "politala-staff")
    else:
        # External Gmail or other
        return ("guest", "external-guest")
```

#### B. Access Sessions (Enhanced RadAcct)

```python
class AccessSession(SQLModel, table=True):
    """
    [HOTSPOT] Enhanced session tracking with authentication context.
    Complements radacct with hotspot-specific metadata.
    """
    __tablename__ = "access_sessions"
    __table_args__ = (
        Index("ix_access_session_username_time", "username", "login_at"),
        Index("ix_access_session_device_id", "device_id"),
        Index("ix_access_session_active", "username", postgresql_where=text("logout_at IS NULL")),
    )

    id: int | None = Field(default=None, primary_key=True)

    # Link to RADIUS session
    acct_session_id: str = Field(max_length=64, nullable=False, index=True)
    acct_unique_id: str | None = Field(default=None, max_length=32, index=True)

    # User identity
    username: str = Field(max_length=64, nullable=False, index=True)
    oauth_identity_id: int | None = Field(
        default=None,
        foreign_key="user_oauth_identities.id"
    )

    # Device info
    device_id: int | None = Field(
        default=None,
        foreign_key="access_devices.id"
    )
    mac_address: str = Field(max_length=17, nullable=False, index=True)

    # Network info
    nas_id: int | None = Field(default=None, foreign_key="nas.id")
    nas_ip: str = Field(max_length=45, nullable=False)
    ssid: str = Field(max_length=64, nullable=False, index=True)
    ap_mac: str | None = Field(default=None, max_length=17)  # Called-Station-Id

    # Session timing
    login_at: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False, index=True)
    )
    logout_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True)
    )
    session_duration: int | None = Field(default=None)  # seconds

    # Authentication method
    login_method: str = Field(
        max_length=32,
        nullable=False,
        description="google_oauth, mac_cache, voucher, 802.1x, local_password"
    )

    # Network details
    framed_ip: str | None = Field(default=None, max_length=45)
    vlan_id: int | None = Field(default=None)

    # Traffic (denormalized from radacct for quick access)
    bytes_in: int | None = Field(default=None, sa_column=Column(BigInteger))
    bytes_out: int | None = Field(default=None, sa_column=Column(BigInteger))
    packets_in: int | None = Field(default=None)
    packets_out: int | None = Field(default=None)

    # Client metadata
    login_ip: str | None = Field(default=None, max_length=45)  # Portal client IP
    user_agent: str | None = Field(default=None, max_length=512)

    # Risk & security
    risk_score_at_login: int = Field(default=0, ge=0, le=100)

    # Session termination
    terminate_cause: str | None = Field(default=None, max_length=64)

    # Audit
    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(DateTime(timezone=True), server_default=text("now()"))
    )
```

#### C. MAC Authentication Cache

```python
class MACAuthCache(SQLModel, table=True):
    """
    [HOTSPOT] MAC-based auto-login cache.
    Allows users to auto-authenticate based on MAC address without portal redirect.
    """
    __tablename__ = "mac_auth_cache"
    __table_args__ = (
        UniqueConstraint("mac_address", "ssid", name="uq_mac_auth_cache_mac_ssid"),
        Index("ix_mac_auth_active", "mac_address", "expires_at"),
        Index("ix_mac_auth_username", "username"),
    )

    id: int | None = Field(default=None, primary_key=True)

    # MAC Address (canonical format XX:XX:XX:XX:XX:XX)
    mac_address: str = Field(max_length=17, nullable=False, index=True)

    # User identity
    username: str = Field(max_length=64, nullable=False, index=True)
    oauth_identity_id: int | None = Field(
        default=None,
        foreign_key="user_oauth_identities.id"
    )

    # Device reference
    device_id: int | None = Field(
        default=None,
        foreign_key="access_devices.id"
    )

    # Network context
    ssid: str = Field(max_length=64, nullable=False, index=True)
    nas_id: int | None = Field(default=None, foreign_key="nas.id")

    # Profile to apply (references radius_profiles.name or radusergroup.groupname)
    profile_name: str = Field(max_length=64, nullable=False)

    # Cache validity
    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(DateTime(timezone=True), server_default=text("now()"), index=True)
    )
    expires_at: datetime = Field(
        sa_column=Column(DateTime(timezone=True), nullable=False, index=True),
        description="Auto-login valid until this time"
    )

    # Trust level (affects TTL and restrictions)
    trust_level: str = Field(
        max_length=16,
        default="standard",
        description="standard (real MAC, 14-30d), low (random MAC, 1-3d), high (registered device, 90d)"
    )

    # MAC randomization detection
    locally_administered: bool = Field(
        default=False,
        description="True if MAC address has locally-administered bit set (random MAC)"
    )

    # Usage tracking
    last_used_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True)
    )
    use_count: int = Field(default=0)

    # Status
    is_active: bool = Field(default=True, index=True)
    revoked_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True)
    )
    revoked_reason: str | None = Field(default=None, max_length=255)
```

**Helper Functions**:
```python
def is_mac_locally_administered(mac: str) -> bool:
    """
    Check if MAC address is locally administered (random).
    Bit 1 of first octet (U/L bit).
    """
    first_octet = int(mac.split(':')[0], 16)
    return bool(first_octet & 0x02)

def calculate_cache_ttl(user_type: str, trust_level: str) -> timedelta:
    """
    Calculate cache expiry based on user type and trust level.

    Returns timedelta to add to current time.
    """
    if trust_level == "high":
        # Registered, trusted devices
        return timedelta(days=90 if user_type == "staff" else 30)
    elif trust_level == "standard":
        # Normal cache
        if user_type == "staff":
            return timedelta(days=30)
        elif user_type == "mahasiswa":
            return timedelta(days=7)
        else:  # guest
            return timedelta(days=1)
    else:  # low (random MAC)
        return timedelta(days=1)
```

#### D. Access Devices (User Device Registry)

```python
class AccessDevice(SQLModel, table=True):
    """
    [HOTSPOT] User-registered devices for enhanced trust and tracking.
    Allows users to manage their own devices via self-service portal.
    """
    __tablename__ = "access_devices"
    __table_args__ = (
        UniqueConstraint("username", "mac_address", name="uq_access_device_user_mac"),
        Index("ix_access_device_mac", "mac_address"),
        Index("ix_access_device_username", "username"),
    )

    id: int | None = Field(default=None, primary_key=True)

    # Owner
    username: str = Field(max_length=64, nullable=False, index=True)
    oauth_identity_id: int | None = Field(
        default=None,
        foreign_key="user_oauth_identities.id"
    )

    # Device identity
    mac_address: str = Field(max_length=17, nullable=False, index=True)

    # User-provided metadata
    device_name: str | None = Field(
        default=None,
        max_length=64,
        description="User-friendly name (e.g., 'iPhone Rudi', 'Laptop Kerja')"
    )
    device_type: str | None = Field(
        default=None,
        max_length=32,
        description="phone, laptop, tablet, iot, other"
    )
    os_type: str | None = Field(default=None, max_length=64)  # iOS, Android, Windows, etc.

    # Detection (auto-filled from User-Agent or DHCP fingerprint)
    detected_vendor: str | None = Field(default=None, max_length=64)  # Apple, Samsung, etc.
    detected_model: str | None = Field(default=None, max_length=128)

    # MAC characteristics
    locally_administered: bool = Field(default=False)

    # Trust level
    is_trusted: bool = Field(
        default=False,
        description="User explicitly marked as trusted device (enables high trust level)"
    )

    # Registration
    registered_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(DateTime(timezone=True), server_default=text("now()"), index=True)
    )
    first_seen_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True)
    )
    last_seen_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), nullable=True)
    )

    # Usage counters
    total_sessions: int = Field(default=0)
    total_bytes: int = Field(default=0, sa_column=Column(BigInteger))

    # Status
    is_active: bool = Field(default=True, index=True)
    is_blocked: bool = Field(default=False)
    blocked_reason: str | None = Field(default=None, max_length=255)

    # Notes
    notes: str | None = Field(default=None, max_length=500)

    # Audit
    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(DateTime(timezone=True), server_default=text("now()"))
    )
    updated_at: datetime | None = Field(
        default=None,
        sa_column=Column(DateTime(timezone=True), onupdate=text("now()"))
    )
```

#### E. Authentication Events (Security Audit)

```python
class AuthEvent(SQLModel, table=True):
    """
    [HOTSPOT] Authentication attempt logging for security audit.
    Tracks all login attempts (success/failure) for anomaly detection.
    """
    __tablename__ = "auth_events"
    __table_args__ = (
        Index("ix_auth_event_username_time", "username", "timestamp"),
        Index("ix_auth_event_ip_time", "ip_address", "timestamp"),
        Index("ix_auth_event_type", "event_type", "timestamp"),
    )

    id: int | None = Field(default=None, primary_key=True)

    # User identity (nullable for failed attempts without valid username)
    username: str | None = Field(default=None, max_length=64, index=True)
    oauth_identity_id: int | None = Field(
        default=None,
        foreign_key="user_oauth_identities.id"
    )

    # Event classification
    event_type: str = Field(
        max_length=32,
        nullable=False,
        index=True,
        description="login_success, login_failed, logout, oauth_success, oauth_failed, mac_auth_success, mac_auth_failed"
    )

    # Authentication provider
    provider: str | None = Field(
        default=None,
        max_length=32,
        description="google, local, mac, voucher, 802.1x"
    )

    # Network context
    ip_address: str = Field(max_length=45, nullable=False, index=True)
    user_agent: str | None = Field(default=None, max_length=512)
    device_mac: str | None = Field(default=None, max_length=17, index=True)
    nas_id: int | None = Field(default=None, foreign_key="nas.id")
    ssid: str | None = Field(default=None, max_length=64)

    # Geolocation (optional, via IP lookup)
    geo_country: str | None = Field(default=None, max_length=2)  # ISO code
    geo_city: str | None = Field(default=None, max_length=128)
    geo_lat: float | None = Field(default=None)
    geo_lon: float | None = Field(default=None)

    # Failure details
    failure_reason: str | None = Field(default=None, max_length=255)

    # Risk scoring at event time
    risk_score: int = Field(default=0, ge=0, le=100)
    risk_factors: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(JSONB, nullable=False, server_default=text("'{}'::jsonb")),
        description="Breakdown of risk contributors"
    )

    # Action taken
    action_taken: str | None = Field(
        default=None,
        max_length=64,
        description="allowed, blocked, restricted, mfa_required, manual_review"
    )

    # Timestamp
    timestamp: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(DateTime(timezone=True), server_default=text("now()"), index=True, nullable=False)
    )

    # Additional context
    extra_data: dict[str, Any] = Field(
        default_factory=dict,
        sa_column=Column(JSONB, nullable=False, server_default=text("'{}'::jsonb"))
    )
```

---

## 2. RADIUS Group Definitions (Email-Based)

### 2.1. Pre-defined Groups in `radusergroup` / `radgroupreply`

Kita akan membuat grup standar berdasarkan domain email:

#### Group: `politala-staff`
**For**: @politala.ac.id (dosen, staff kampus)

```sql
-- radgroupreply entries
INSERT INTO radgroupreply (groupname, attribute, op, value, comment) VALUES
('politala-staff', 'Mikrotik-Rate-Limit', '=', '50M/50M', 'Staff bandwidth'),
('politala-staff', 'Tunnel-Type', '=', 'VLAN', 'VLAN encapsulation'),
('politala-staff', 'Tunnel-Medium-Type', '=', 'IEEE-802', 'Ethernet VLAN'),
('politala-staff', 'Tunnel-Private-Group-Id', '=', '10', 'Staff VLAN 10'),
('politala-staff', 'Session-Timeout', '=', '28800', '8 hours session'),
('politala-staff', 'Idle-Timeout', '=', '1800', '30 min idle');

-- radgroupcheck (optional limits)
INSERT INTO radgroupcheck (groupname, attribute, op, value, comment) VALUES
('politala-staff', 'Simultaneous-Use', ':=', '5', 'Max 5 concurrent devices');
```

#### Group: `politala-mahasiswa`
**For**: @mhs.politala.ac.id (mahasiswa)

```sql
INSERT INTO radgroupreply (groupname, attribute, op, value, comment) VALUES
('politala-mahasiswa', 'Mikrotik-Rate-Limit', '=', '20M/20M', 'Student bandwidth'),
('politala-mahasiswa', 'Tunnel-Type', '=', 'VLAN', 'VLAN encapsulation'),
('politala-mahasiswa', 'Tunnel-Medium-Type', '=', 'IEEE-802', 'Ethernet VLAN'),
('politala-mahasiswa', 'Tunnel-Private-Group-Id', '=', '20', 'Student VLAN 20'),
('politala-mahasiswa', 'Session-Timeout', '=', '14400', '4 hours session'),
('politala-mahasiswa', 'Idle-Timeout', '=', '900', '15 min idle');

INSERT INTO radgroupcheck (groupname, attribute, op, value, comment) VALUES
('politala-mahasiswa', 'Simultaneous-Use', ':=', '3', 'Max 3 concurrent devices');
```

#### Group: `external-guest`
**For**: Gmail external, non-campus email

```sql
INSERT INTO radgroupreply (groupname, attribute, op, value, comment) VALUES
('external-guest', 'Mikrotik-Rate-Limit', '=', '5M/5M', 'Guest bandwidth'),
('external-guest', 'Tunnel-Type', '=', 'VLAN', 'VLAN encapsulation'),
('external-guest', 'Tunnel-Medium-Type', '=', 'IEEE-802', 'Ethernet VLAN'),
('external-guest', 'Tunnel-Private-Group-Id', '=', '30', 'Guest VLAN 30'),
('external-guest', 'Session-Timeout', '=', '3600', '1 hour session'),
('external-guest', 'Idle-Timeout', '=', '600', '10 min idle');

INSERT INTO radgroupcheck (groupname, attribute, op, value, comment) VALUES
('external-guest', 'Simultaneous-Use', ':=', '2', 'Max 2 devices');
```

#### Group: `politala-vip`
**For**: Rektor, pejabat, tamu VIP (manual assignment)

```sql
INSERT INTO radgroupreply (groupname, attribute, op, value, comment) VALUES
('politala-vip', 'Mikrotik-Rate-Limit', '=', '100M/100M', 'VIP bandwidth'),
('politala-vip', 'Tunnel-Private-Group-Id', '=', '10', 'Staff VLAN (same as staff)'),
('politala-vip', 'Session-Timeout', '=', '86400', '24 hours');

INSERT INTO radgroupcheck (groupname, attribute, op, value) VALUES
('politala-vip', 'Simultaneous-Use', ':=', '10');
```

### 2.2. Auto-Assignment Logic

```python
# Service: user_service.py or hotspot_service.py

async def create_user_from_oauth(
    email: str,
    oauth_data: dict,
    hd: str | None
) -> UserOAuthIdentity:
    """
    Create user from OAuth login and auto-assign to group.
    """
    # Determine user type and group
    user_type, auto_group = assign_auto_group(email, hd)

    # Create username (use email or sanitized version)
    username = email  # or email.replace('@', '_at_').replace('.', '_')

    # Create OAuth identity record
    oauth_identity = UserOAuthIdentity(
        provider="google",
        subject=oauth_data['sub'],
        email=email,
        email_verified=oauth_data.get('email_verified', False),
        hd=hd,
        username=username,
        user_type=user_type,
        auto_group=auto_group,
        full_name=oauth_data.get('name'),
        picture_url=oauth_data.get('picture'),
    )

    # Save to DB
    session.add(oauth_identity)
    await session.flush()

    # Create RADIUS user-group mapping
    rad_user_group = RadUserGroup(
        username=username,
        groupname=auto_group,
        priority=1,
        comment=f"Auto-assigned from {hd or 'external'} login"
    )
    session.add(rad_user_group)

    # Optionally create radcheck entry for tracking
    # (Not needed if using MAC auth or OAuth)

    await session.commit()
    return oauth_identity
```

---

## 3. Integration Flow

### 3.1. Google OAuth Login → RADIUS Session

```mermaid
sequenceDiagram
    participant User
    participant Portal as Hotspot Portal
    participant CNIAP as CNIAP FastAPI
    participant DB as PostgreSQL
    participant FreeRADIUS
    participant Mikrotik as Mikrotik NAS

    User->>Mikrotik: Connect to WiFi SSID
    Mikrotik->>User: Redirect to Portal
    User->>Portal: Click "Login with Google"
    Portal->>Google: OAuth flow
    Google-->>Portal: OAuth tokens + user info
    Portal->>CNIAP: POST /api/v1/hotspot/oauth-login
    Note right of CNIAP: {email, google_id, mac, ip, nas_id}

    CNIAP->>DB: Check user_oauth_identities
    alt User exists
        CNIAP->>DB: Update last_login, risk_score
    else New user
        CNIAP->>DB: Create UserOAuthIdentity
        CNIAP->>DB: Assign to auto_group (radusergroup)
    end

    CNIAP->>DB: Create or update AccessDevice
    CNIAP->>DB: Create MACAuthCache entry
    Note right of DB: Cache for 7-30 days based on user_type

    CNIAP->>DB: Create AuthEvent (login_success)

    CNIAP-->>Portal: {success: true, username, profile}
    Portal->>Mikrotik: Trigger RADIUS auth (or callback API)
    Mikrotik->>FreeRADIUS: Access-Request (mac=XX:XX, user=email@...)

    FreeRADIUS->>DB: Query radusergroup → get auto_group
    FreeRADIUS->>DB: Query radgroupreply → get attributes
    FreeRADIUS-->>Mikrotik: Access-Accept + attributes
    Note right of FreeRADIUS: Mikrotik-Rate-Limit, VLAN, Session-Timeout

    Mikrotik-->>User: Grant internet access

    Mikrotik->>FreeRADIUS: Accounting-Request (Start)
    FreeRADIUS->>DB: INSERT radacct
    CNIAP->>DB: Create access_sessions
```

### 3.2. Auto-Login via MAC Cache

```mermaid
sequenceDiagram
    participant User
    participant Mikrotik
    participant FreeRADIUS
    participant DB

    User->>Mikrotik: Reconnect to WiFi (same MAC)
    Mikrotik->>FreeRADIUS: Access-Request (mac=XX:XX, ssid=Politala)

    FreeRADIUS->>DB: Query mac_auth_cache
    Note right of DB: WHERE mac_address = XX:XX<br/>AND ssid = 'Politala'<br/>AND expires_at > NOW()<br/>AND is_active = true

    alt Cache hit
        DB-->>FreeRADIUS: Return {username, profile_name}
        FreeRADIUS->>DB: Query radusergroup → radgroupreply
        FreeRADIUS-->>Mikrotik: Access-Accept + attributes
        Note right of FreeRADIUS: No portal redirect!

        FreeRADIUS->>DB: UPDATE mac_auth_cache SET last_used_at
    else Cache miss
        FreeRADIUS-->>Mikrotik: Access-Reject
        Mikrotik->>User: Redirect to captive portal
    end
```

---

## 4. FreeRADIUS Configuration

### 4.1. MAC Auth Unlang (`sites-available/hotspot`)

```unlang
# File: /etc/freeradius/3.0/sites-available/hotspot

authorize {
    # 1. Try MAC Auth Cache first
    if ("%{Calling-Station-Id}" && "%{Called-Station-Id}") {
        # Query MAC cache
        update control {
            Tmp-String-0 := "%{sql:SELECT username FROM mac_auth_cache \
                WHERE mac_address = '%{Calling-Station-Id}' \
                  AND ssid = '%{Called-Station-Id}' \
                  AND expires_at > NOW() \
                  AND is_active = true \
                LIMIT 1}"
        }

        if ("%{control:Tmp-String-0}") {
            # Cache hit! Set username and accept
            update request {
                User-Name := "%{control:Tmp-String-0}"
            }

            # Load group reply attributes
            update control {
                Auth-Type := Accept
            }

            # Standard FreeRADIUS group processing will load radusergroup → radgroupreply
            sql

            # Update cache last_used_at (async, fire-and-forget)
            # Can use program module to call external script

            # Log MAC auth success
            ok
        }
    }

    # 2. If no MAC cache, check standard radcheck (for manual users, vouchers, etc.)
    sql

    # 3. If still no match, reject (will trigger captive portal on Mikrotik)
    if (!ok) {
        reject
    }
}

authenticate {
    # MAC auth doesn't need password check
    Auth-Type Accept {
        ok
    }

    # For other auth types (PAP, etc.)
    pap
}

post-auth {
    # Log successful auth
    sql

    # Update access_sessions (via exec program or REST API call to CNIAP)
    # exec

    Post-Auth-Type REJECT {
        # Log failed auth to radpostauth
        sql

        # Optional: Call CNIAP API to log AuthEvent
        attr_filter.access_reject
    }
}

accounting {
    # Standard accounting to radacct
    sql

    # Optional: Sync to access_sessions
    # exec
}
```

### 4.2. SQL Queries (`mods-config/sql/main/postgresql/queries.conf`)

Add or modify:

```sql
# Get user groups (standard)
group_membership_query = "\
    SELECT groupname \
    FROM radusergroup \
    WHERE username = '%{SQL-User-Name}' \
    ORDER BY priority"

# Get group reply attributes
authorize_group_reply_query = "\
    SELECT groupname, attribute, value, op \
    FROM radgroupreply \
    WHERE groupname IN (%{group}) \
    ORDER BY groupname"
```

---

## 5. API Endpoints

### 5.1. Hotspot Portal Integration

```python
# File: app/api/v1/endpoints/hotspot.py

@router.post("/oauth-login")
async def hotspot_oauth_login(
    data: HotspotOAuthLogin,
    session: AsyncSession = Depends(get_session),
):
    """
    Handle OAuth login from captive portal.

    1. Create/update UserOAuthIdentity
    2. Auto-assign to group based on email domain
    3. Create MAC auth cache
    4. Create access device record
    5. Log auth event
    """
    # Validate email, google_id
    oauth_identity = await get_or_create_oauth_identity(
        session,
        provider="google",
        email=data.email,
        google_id=data.google_id,
        hd=data.hd,
    )

    # Create/update device
    device = await register_device(
        session,
        username=oauth_identity.username,
        mac_address=data.mac,
        user_agent=data.user_agent,
    )

    # Create MAC cache for auto-login
    cache_ttl = calculate_cache_ttl(
        oauth_identity.user_type,
        device.trust_level
    )
    mac_cache = MACAuthCache(
        mac_address=data.mac,
        username=oauth_identity.username,
        oauth_identity_id=oauth_identity.id,
        device_id=device.id,
        ssid=data.ssid,
        profile_name=oauth_identity.auto_group,
        expires_at=utcnow() + cache_ttl,
        trust_level=device.trust_level,
        locally_administered=is_mac_locally_administered(data.mac),
    )
    session.add(mac_cache)

    # Log auth event
    auth_event = AuthEvent(
        username=oauth_identity.username,
        oauth_identity_id=oauth_identity.id,
        event_type="oauth_success",
        provider="google",
        ip_address=data.ip,
        user_agent=data.user_agent,
        device_mac=data.mac,
        nas_id=data.nas_id,
        ssid=data.ssid,
        risk_score=oauth_identity.risk_score,
    )
    session.add(auth_event)

    await session.commit()

    return {
        "success": True,
        "username": oauth_identity.username,
        "profile": oauth_identity.auto_group,
        "cache_ttl": int(cache_ttl.total_seconds()),
    }
```

### 5.2. Session Management

```python
@router.get("/sessions/active")
async def get_active_sessions(
    session: AsyncSession = Depends(get_session),
    current_user: AdminUser = Depends(get_current_admin),
    filters: SessionFilters = Depends(),
):
    """
    List active sessions with filters.
    Joins access_sessions + radacct for real-time data.
    """
    query = select(AccessSession).where(AccessSession.logout_at.is_(None))

    if filters.username:
        query = query.where(AccessSession.username.contains(filters.username))
    if filters.ssid:
        query = query.where(AccessSession.ssid == filters.ssid)
    if filters.nas_id:
        query = query.where(AccessSession.nas_id == filters.nas_id)

    result = await session.execute(query)
    sessions = result.scalars().all()

    return sessions


@router.post("/sessions/disconnect")
async def disconnect_sessions(
    data: SessionDisconnect,
    session: AsyncSession = Depends(get_session),
    current_user: AdminUser = Depends(get_current_admin),
):
    """
    Send CoA Disconnect to NAS for selected sessions.
    """
    # Get session details
    sessions_query = select(AccessSession).where(
        AccessSession.id.in_(data.session_ids),
        AccessSession.logout_at.is_(None)
    )
    sessions = (await session.execute(sessions_query)).scalars().all()

    # Send CoA to each NAS
    results = []
    for sess in sessions:
        try:
            # Call radius_coa_service
            await send_coa_disconnect(
                nas_ip=sess.nas_ip,
                username=sess.username,
                acct_session_id=sess.acct_session_id,
            )
            results.append({"session_id": sess.id, "status": "success"})
        except Exception as e:
            results.append({"session_id": sess.id, "status": "failed", "error": str(e)})

    return {"results": results}
```

---

## 6. Migration from Existing System

### 6.1. From Mikrotik User Manager

```python
# Script: scripts/migrate_from_mikrotik_um.py

async def migrate_users_from_um():
    """
    Import users from Mikrotik UM export.
    CSV format: username, password, group
    """
    with open('um_export.csv') as f:
        reader = csv.DictReader(f)
        for row in reader:
            # Create radcheck entry (if password auth needed)
            radcheck = RadCheck(
                username=row['username'],
                attribute='Cleartext-Password',  # Or NT-Password for hashed
                op=':=',
                value=row['password'],  # Hash first!
                comment='Migrated from UM'
            )

            # Map UM group to new group
            um_group = row['group']
            new_group = map_um_group_to_cniap(um_group)

            rad_user_group = RadUserGroup(
                username=row['username'],
                groupname=new_group,
                priority=1,
                comment=f'Migrated from UM group: {um_group}'
            )

            session.add(radcheck)
            session.add(rad_user_group)

    await session.commit()

def map_um_group_to_cniap(um_group: str) -> str:
    """Map Mikrotik UM groups to CNIAP groups."""
    mapping = {
        'Dosen': 'politala-staff',
        'Mahasiswa': 'politala-mahasiswa',
        'Tamu': 'external-guest',
    }
    return mapping.get(um_group, 'external-guest')
```

---

## 7. Summary

### Database Tables (New)
1. ✅ `user_oauth_identities` - OAuth identity dengan auto-group assignment
2. ✅ `access_sessions` - Enhanced session tracking
3. ✅ `mac_auth_cache` - MAC-based auto-login
4. ✅ `access_devices` - User device registry
5. ✅ `auth_events` - Security audit log

### RADIUS Tables (Existing, digunakan)
1. ✅ `radcheck` - User credentials
2. ✅ `radreply` - User-specific attributes
3. ✅ `radusergroup` - User to group mapping
4. ✅ `radgroupcheck` - Group constraints
5. ✅ `radgroupreply` - Group attributes (VLAN, bandwidth)
6. ✅ `radacct` - Accounting logs
7. ✅ `nas` - Network devices

### Email-Based Groups
1. ✅ `politala-staff` (@politala.ac.id) - 50Mbps, VLAN 10, 8h session
2. ✅ `politala-mahasiswa` (@mhs.politala.ac.id) - 20Mbps, VLAN 20, 4h session
3. ✅ `external-guest` (other) - 5Mbps, VLAN 30, 1h session
4. ✅ `politala-vip` (manual) - 100Mbps, VLAN 10, 24h session

### Integration Points
1. ✅ Portal → CNIAP API → Database
2. ✅ CNIAP → radusergroup auto-assignment
3. ✅ FreeRADIUS unlang → mac_auth_cache query
4. ✅ FreeRADIUS → radacct + access_sessions
5. ✅ CoA untuk disconnect/change profile

---

*Versi: 2.0 (Updated with Database Schema)*
*Last Updated: 2026-12-09*
*Konsisten dengan arsitektur existing: FastAPI + FreeRADIUS + TimescaleDB*
