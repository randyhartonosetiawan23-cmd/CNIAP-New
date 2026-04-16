# 2026-12-15 - Radius Container Fix

## Summary
Fixed FreeRADIUS container crash-loop and database schema issue.

## Issues Fixed

### 1. FreeRADIUS Container Crash (Exit Code 1)
**Root Cause:** Multiple configuration mismatches between config files and Alpine Docker image.

**Fixes Applied:**
- `radiusd.conf`: Changed `raddbdir = /etc/freeradius` → `/etc/raddb` (Alpine path)
- `radiusd.conf`: Changed `logdir = /var/log/freeradius` → `/var/log/radius`
- `radiusd.conf`: Changed `name = freeradius` → `radiusd`
- `radiusd.conf`: Commented out `user = freerad` / `group = freerad` (not in Alpine)
- `Dockerfile.radius`: Removed unnecessary user creation
- `Dockerfile.radius`: Added log directory creation and explicit CMD

### 2. Database Error "column type does not exist"
**Root Cause:** SQLModel field `type_: NasType` was creating column `type_` but FreeRADIUS SQL query expects `type`.

**Fixes Applied:**
- `radius.py`: Added explicit column name `"type"` to `sa_column=Column("type", ...)`
- Database: Renamed column `ALTER TABLE nas RENAME COLUMN type_ TO type`

## Files Modified
- `backend/radius-config/radiusd.conf`
- `backend/Dockerfile.radius`
- `backend/app/models/radius.py`

## Verification
All 10 containers now running:
- ✅ backend (healthy)
- ✅ frontend (healthy)
- ✅ db (healthy)
- ✅ redis (healthy)
- ✅ rabbitmq (healthy)
- ✅ rust_engine (healthy)
- ✅ go_engine (healthy)
- ✅ taskiq_worker (healthy)
- ✅ taskiq_scheduler (healthy)
- ✅ **radius** (Ready to process requests on ports 1812/1813)
