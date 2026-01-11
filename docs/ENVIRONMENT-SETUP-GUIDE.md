# Environment Configuration Guide

## Phase 1, Task 1.1 - Apply Environment Configuration

### Step-by-Step Process

#### 1. Generate Secure Secrets
```bash
cd /home/shin/deploy/campus-nms
./scripts/generate-secrets.sh > /tmp/secrets.txt
```

This will generate:
- `SECRET_KEY` (64 chars) - Main application secret
- `JWT_SECRET_KEY` (64 chars) - JWT signing
- `POSTGRES_PASSWORD` (32 chars) - Database
- `REDIS_PASSWORD` (32 chars) - Cache
- `RABBITMQ_DEFAULT_PASS` (32 chars) - Message queue
- `RADIUS_SECRET` (32 chars) - FreeRADIUS shared secret
- `RADIUS_COA_SECRET` (32 chars) - CoA authentication
- `AES_KEY_COLUMN_ENCRYPTION` (64 hex) - Column encryption
- `AES_KEY_PII` (64 hex) - PII encryption
- And more...

#### 2. Compare Environment Files
```bash
cd deployment/environments

# Backup existing
cp backend.dev.env backend.dev.env.backup

# Open both files side-by-side
# - backend.dev.env (current)
# - backend.dev.env.NEW (new with 100+ variables)
```

#### 3. Merge Configuration

**Option A: Start Fresh (Recommended for Dev)**
```bash
# Use the new file as base
cp backend.dev.env.NEW backend.dev.env

# Then fill in secrets from /tmp/secrets.txt
# nano backend.dev.env
```

**Option B: Manual Merge**
Review `backend.dev.env.NEW` and add new sections to `backend.dev.env`:
- OWASP Top 10 configurations
- Zero Trust settings
- RADIUS hardening parameters
- Rate limiting config
- Audit logging settings
- Crypto settings

#### 4. Critical Variables to Set

**MUST CHANGE (Security Critical):**
```bash
# Core
SECRET_KEY="<from generate-secrets.sh>"
JWT_SECRET_KEY="<different from SECRET_KEY>"

# Database
POSTGRES_PASSWORD="<strong password>"

# Cache & Queue
REDIS_PASSWORD="<strong password>"
RABBITMQ_DEFAULT_USER="campus_nms_user"
RABBITMQ_DEFAULT_PASS="<strong password>"

# RADIUS (MVP - CRITICAL)
RADIUS_SECRET="<16+ chars minimum>"
RADIUS_COA_SECRET="<separate secret>"

# Encryption
AES_KEY_COLUMN_ENCRYPTION="<64 hex chars>"
AES_KEY_PII="<64 hex chars>"
```

**SHOULD REVIEW (Feature Configuration):**
```bash
# OWASP A05 - Security Headers
CSP_POLICY="default-src 'self'; ..."
HSTS_MAX_AGE=63072000
HSTS_INCLUDE_SUBDOMAINS=true
HSTS_PRELOAD=false

# OWASP A07 - Authentication
JWT_ACCESS_TOKEN_EXPIRE_MINUTES=30
JWT_REFRESH_TOKEN_EXPIRE_DAYS=7
PASSWORD_MIN_LENGTH=12
PASSWORD_REQUIRE_UPPERCASE=true
PASSWORD_REQUIRE_LOWERCASE=true
PASSWORD_REQUIRE_NUMBERS=true
PASSWORD_REQUIRE_SPECIAL=true

# OWASP A03 - Injection Protection
DB_STATEMENT_TIMEOUT=60000
DB_QUERY_TIMEOUT=30
DB_POOL_PRE_PING=true

# Rate Limiting
RATE_LIMIT_ENABLED=true
RATE_LIMIT_PER_MINUTE=60
RATE_LIMIT_BURST=20

# Audit Logging
AUDIT_LOG_ENABLED=true
AUDIT_LOG_RETENTION_DAYS=90
```

#### 5. Verify Configuration
```bash
# Check syntax (no command substitution errors)
grep -E '\$\{.*\}' backend.dev.env

# Verify all critical secrets are set (not placeholders)
grep -E '(SECRET_KEY|PASSWORD|RADIUS_SECRET).*=.*PLACEHOLDER' backend.dev.env

# Should return empty - if not, secrets not set!
```

#### 6. Set File Permissions
```bash
chmod 600 backend.dev.env
chmod 600 backend.prod.env  # if it exists

# Verify
ls -la backend.*.env
# Should show: -rw------- (600)
```

#### 7. Environment-Specific Notes

**Development (`backend.dev.env`):**
- DEBUG=true
- ENVIRONMENT=development
- Less restrictive rate limits
- Permissive CSP (for dev tools)
- Database migrations auto-run

**Production (`backend.prod.env`):**
- DEBUG=false
- ENVIRONMENT=production
- Strict rate limits
- Strict CSP (no unsafe-inline)
- Database SSL enforced
- All security features enabled
- Separate secrets (never reuse dev secrets!)

### Verification Checklist

After configuration, verify:
- [ ] `SECRET_KEY` is 64+ characters, random
- [ ] `JWT_SECRET_KEY` is different from `SECRET_KEY`
- [ ] All passwords are strong (32+ chars)
- [ ] `RADIUS_SECRET` is 16+ characters minimum
- [ ] AES keys are 64 hex characters
- [ ] File permissions are 600
- [ ] No placeholder values remain
- [ ] No syntax errors (no unresolved ${VAR})

### Common Issues

**Issue: Docker Compose can't read variables**
```bash
# Check shell variable substitution
# Should NOT use ${VAR} in .env file
# Should be: VAR=value
```

**Issue: RabbitMQ auth fails**
```bash
# Ensure both are set
RABBITMQ_DEFAULT_USER=campus_nms_user
RABBITMQ_DEFAULT_PASS=<your_password>

# NOT: RABBITMQ_USER (old naming)
```

**Issue: Database connection fails**
```bash
# Check these match
POSTGRES_USER=campus_nms
POSTGRES_PASSWORD=<your_password>
POSTGRES_DB=campus_nms_dev
POSTGRES_SERVER=db  # Docker service name
```

### Security Best Practices

1. **Never commit .env files**
   - Already in .gitignore
   - Double-check before commits

2. **Rotate secrets periodically**
   - Production: Every 90 days
   - After any suspected breach: Immediately

3. **Use secret management for production**
   - AWS Secrets Manager
   - HashiCorp Vault
   - Azure Key Vault

4. **Separate dev/staging/prod secrets**
   - Never reuse secrets across environments
   - Different database passwords
   - Different API keys

5. **Backup secrets securely**
   - Encrypted backup
   - Secure storage (password manager)
   - Access control

### Next Steps After Configuration

Once `backend.dev.env` is ready:
```bash
# 1. Restart services (Phase 1, Task 1.2)
make down-clean
make cleanup-standard
make up-clean

# 2. Check logs (Phase 1, Task 1.3)
make backend-logs

# 3. Health check
curl http://localhost:8000/api/v1/health

# 4. Verify security headers
curl -I http://localhost:8000/
```

### Documentation Reference

- Environment variables: `deployment/environments/.env.example`
- Security config: `docs/Security-Configuration-Guide.md` (to be created)
- FreeRADIUS: `docs/FreeRADIUS-Security-Best-Practices.md` (to be created)
