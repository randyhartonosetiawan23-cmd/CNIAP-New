# 2026-12-15 - RabbitMQ Security Hardening

## Summary
Removed hardcoded default credentials from RabbitMQ configuration.

## Changes Made

### rabbitmq.conf
**Before (Insecure):**
```ini
default_user = guest
default_pass = guest
default_user_tags.administrator = true
```

**After (Secure):**
```ini
# [SECURITY] Do NOT hardcode credentials here!
# RabbitMQ uses RABBITMQ_DEFAULT_USER and RABBITMQ_DEFAULT_PASS from environment.
# These are set in docker-compose via env_file: backend.dev.env
default_vhost = /
```

## Environment Variables
RabbitMQ now uses these from `backend.dev.env`:
- `RABBITMQ_DEFAULT_USER` - Default admin username
- `RABBITMQ_DEFAULT_PASS` - Default admin password

## Security Improvements
- ✅ Removed hardcoded `guest/guest` credentials
- ✅ Credentials loaded from environment variables
- ✅ `loopback_users.guest = true` already enforced (restricts guest to localhost)
- ✅ Service users pre-defined in `definitions.json` with hashed passwords

## OWASP Compliance
- A02: No plaintext passwords in config files
- A05: Credentials externalized to environment
