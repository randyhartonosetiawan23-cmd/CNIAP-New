# CNIAP Implementation Roadmap v3.0

> **Status:** Ready for Execution
> **Updated:** 2025-12-09 12:56 WIB

---

## Quick Start (Phase 0)

```bash
# 1. Update dependencies
cd backend && poetry lock && poetry install

# 2. Verify Docker
cd .. && make docker-health

# 3. Start services
make up

# 4. Check status
make status
```

---

## Phase Overview

| Phase | Focus | Duration | Priority |
|-------|-------|----------|----------|
| **0** | Docker + Hardening | 1-2 days | 🔴 Immediate |
| **1** | AAA Core | 2-3 weeks | 🔴 High |
| **2** | Hotspot Platform | 3-4 weeks | 🔴 High |
| **3** | IPAM Enhancement | 2 weeks | 🟡 Medium |
| **4** | Monitoring/NPM | 2 weeks | 🟡 Medium |
| **5** | NetFlow/Analytics | 3 weeks | 🟢 Later |

---

## Phase 0: Docker Verification & Hardening

### 0.1 Dependencies Update

```bash
# Update poetry lock
cd backend
poetry lock
poetry install

# Verify new packages
poetry show redis        # Should be 7.0.1
poetry show taskiq-redis # Should be 1.2.x
```

### 0.2 Docker Verification

```bash
# From project root
make docker-health

# Expected: All containers healthy
make up
make status

# Test each service
make logs-db       # PostgreSQL logs
make logs-redis    # Redis logs
make logs-rabbit   # RabbitMQ logs
make logs-backend  # Backend logs
```

### 0.3 Backend Health Check

```bash
# API should respond
curl http://localhost:8000/health

# Swagger UI
open http://localhost:8000/docs
```

### 0.4 Acceptance Criteria
- [ ] `poetry install` completes without errors
- [ ] `make up` starts all services
- [ ] `make status` shows all containers healthy
- [ ] `curl localhost:8000/health` returns 200
- [ ] No errors in `make logs`

---

## Phase 1: AAA Core

### 1.1 TaskIQ Redis Backend

**File:** `backend/app/core/taskiq_broker.py`

```python
# Add Redis result backend
from taskiq_redis import RedisAsyncResultBackend

result_backend = RedisAsyncResultBackend(
    redis_url=settings.redis_url,
)

broker = AioPikaBroker(...).with_result_backend(result_backend)
```

### 1.2 Access Profile Models

**New File:** `backend/app/models/access.py`

```python
# AccessProfile - bandwidth, VLAN, ACL
# SessionPolicy - concurrent sessions, timeouts
# BillingProfile - quota, validity, price
# AccessUser - hotspot user identity
# AccessDevice - user device registry
# AccessSession - network session
# AuthEvent - auth event log
```

### 1.3 Email Domain Mapping

**New File:** `backend/app/models/email_policy.py`

```python
class EmailDomainPolicy(SQLModel, table=True):
    __tablename__ = "email_domain_policies"

    id: int | None = Field(default=None, primary_key=True)
    domain_pattern: str  # e.g., "student.politala.ac.id"
    group_key: str       # e.g., "GROUP_STUDENT"
    radius_profile_id: int | None
    mac_cache_days: int = 7
    priority: int = 0
```

### 1.4 API Endpoints

```
POST /api/v1/access/profiles     # CRUD AccessProfile
GET  /api/v1/access/profiles
POST /api/v1/access/users        # CRUD AccessUser
GET  /api/v1/access/sessions     # List active sessions
POST /api/v1/access/sessions/{id}/disconnect  # CoA
```

### 1.5 Verification

```bash
# Run migrations
make migrate-new m="add_access_models"
make migrate

# Test API
curl -X GET http://localhost:8000/api/v1/access/profiles

# Run linters
make lint
make test
```

---

## Phase 2: Hotspot Platform

### 2.1 Google OAuth Setup

**Config:** Add to `.env`

```env
GOOGLE_CLIENT_ID=your-client-id
GOOGLE_CLIENT_SECRET=your-secret
GOOGLE_REDIRECT_URI=https://nms.politala.ac.id/auth/google/callback
```

**New File:** `backend/app/integrations/google_oauth.py`

### 2.2 Captive Portal API

```
POST /api/v1/portal/login          # OAuth login
GET  /api/v1/portal/status         # Check session
POST /api/v1/portal/logout         # Logout
GET  /api/v1/portal/devices        # User devices
POST /api/v1/portal/devices        # Register MAC
```

### 2.3 MAC Cache (Redis)

```python
# Key pattern
hotspot:mac:{mac_addr} -> {
    "user_id": 123,
    "device_id": 456,
    "group_key": "GROUP_STUDENT",
    "expires_at": "2025-12-16T00:00:00Z"
}

# TTL based on group
GROUP_STUDENT: 7 days
GROUP_STAFF: 30 days
GROUP_GUEST: 1 day
```

### 2.4 FreeRADIUS Integration

**Update:** `backend/radius-config/mods-available/sql`

```sql
# Query untuk MAC cache check
authorize {
    # Check MAC in cache first
    # If found, accept immediately
    # If not, redirect to captive portal
}
```

### 2.5 Verification

```bash
# Test OAuth flow (manual)
1. Navigate to portal login page
2. Click "Login with Google"
3. Authorize application
4. Verify redirect to dashboard

# Test MAC cache
1. Login via portal
2. Disconnect WiFi
3. Reconnect - should auto-login
```

---

## Implementation Sequence

```mermaid
gantt
    title CNIAP Implementation Timeline
    dateFormat YYYY-MM-DD

    section Phase 0
    Docker Verification    :p0a, 2025-12-09, 1d
    Dependency Update      :p0b, after p0a, 1d

    section Phase 1
    TaskIQ Redis Backend   :p1a, after p0b, 2d
    Access Models          :p1b, after p1a, 3d
    Email Domain Policy    :p1c, after p1b, 2d
    API Endpoints          :p1d, after p1c, 3d
    Testing                :p1e, after p1d, 2d

    section Phase 2
    Google OAuth           :p2a, after p1e, 3d
    Portal API             :p2b, after p2a, 4d
    MAC Cache              :p2c, after p2b, 3d
    FreeRADIUS Integration :p2d, after p2c, 4d
    Testing                :p2e, after p2d, 3d
```

---

## Files to Create/Modify

### New Files
| File | Purpose |
|------|---------|
| `models/access.py` | Access models (User, Device, Session) |
| `models/email_policy.py` | Email domain mapping |
| `schemas/access.py` | Access schemas |
| `services/access_service.py` | Access business logic |
| `services/mac_cache_service.py` | MAC cache operations |
| `api/v1/endpoints/access.py` | Access API |
| `api/v1/endpoints/portal.py` | Portal API |
| `integrations/google_oauth.py` | OAuth client |

### Modified Files
| File | Change |
|------|--------|
| `core/config.py` | Add Google OAuth settings |
| `core/taskiq_broker.py` | Add Redis result backend |
| `models/__init__.py` | Export new models |
| `schemas/__init__.py` | Export new schemas |
| `api/v1/router.py` | Include new routers |

---

## Next Immediate Steps

1. **Now:** Run `make up` and verify Docker works
2. **Today:** Update `taskiq_broker.py` with Redis backend
3. **Tomorrow:** Create `access.py` models
4. **This Week:** Complete Phase 1 AAA Core

---

## Commands Reference

```bash
# Phase 0
make docker-health     # Check Docker
make up               # Start services
make status           # Container status
make logs             # All logs

# Phase 1
make migrate-new m="msg"  # New migration
make migrate          # Apply migrations
make lint             # Check code
make test             # Run tests

# Debug
make backend-shell    # Backend shell
make db-shell         # PostgreSQL shell
make redis-cli        # Redis CLI
```
