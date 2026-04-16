# 2026-12-15 - Hotspot Captive Portal Public API

## Summary
Implemented public API endpoints for MikroTik Captive Portal integration and Google OAuth SSO.

## New Files Created

### `backend/app/api/public/` (New Folder)
| File | Purpose |
|------|---------|
| `__init__.py` | Module exports |
| `schemas.py` | Request/Response validation schemas |
| `portal.py` | MikroTik Captive Portal endpoints (login, logout, status, terms) |
| `sso.py` | Google OAuth flow (init, redirect, complete) |

## API Endpoints Added

### Captive Portal (`/api/public/portal/`)
- `POST /login` - Authenticate user from MikroTik
- `POST /logout` - Log session end
- `GET /status` - Check MAC pre-authorization
- `GET /terms` - Terms of Service content

### OAuth SSO (`/api/public/portal/sso/`)
- `GET /google/init` - Start OAuth, return redirect URL
- `GET /google/init/redirect` - Direct browser redirect to Google
- `GET /google/complete` - Handle OAuth callback, create user

## Config Settings Added
```python
# Google OAuth
GOOGLE_CLIENT_ID
GOOGLE_CLIENT_SECRET
GOOGLE_REDIRECT_URI

# Portal
PORTAL_HMAC_SECRET
PORTAL_SESSION_DURATION
PORTAL_SUCCESS_REDIRECT
PORTAL_MAX_DEVICES_PER_USER
PORTAL_AUTO_LOGIN_DAYS
```

## Security Features
- CSRF protection via HMAC-signed state tokens
- Rate limiting ready (via FastAPI Limiter)
- Auth event logging for audit
- MAC address normalization and validation

## Next Steps
1. Configure Google OAuth credentials in `.env`
2. Set up MikroTik walled-garden for backend access
3. Customize captive portal login page HTML
