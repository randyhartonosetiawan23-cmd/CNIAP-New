# Secret Rotation Procedures

## CNIAP Enterprise Secret Management

**Last Updated:** 2026-12-25

---

## Secret Inventory

| Secret | Location | Rotation Frequency | Impact |
|--------|----------|-------------------|--------|
| `SECRET_KEY` | backend.prod.env | 90 days | Session invalidation |
| `JWT_SECRET_KEY` | backend.prod.env | 90 days | All tokens invalidated |
| `RADIUS_SECRET` | backend.prod.env, clients.conf | 60 days | NAS re-auth required |
| `POSTGRES_PASSWORD` | backend.prod.env | 180 days | DB reconnect required |
| `REDIS_PASSWORD` | backend.prod.env | 180 days | Cache reconnect |
| `RABBITMQ_PASS` | backend.prod.env | 180 days | Queue reconnect |

---

## Rotation Procedures

### JWT Secret Key Rotation

**Impact:** All active sessions will be invalidated

**Steps:**
1. Generate new key: `openssl rand -hex 64`
2. Update `backend.prod.env`
3. Rolling restart backend:
   ```bash
   docker compose -f infrastructure/docker-compose.prod.yml up -d --no-deps backend
   ```
4. Notify users to re-login

---

### RADIUS Shared Secret Rotation

**Impact:** All NAS devices need reconfiguration

**Steps:**
1. Generate new secret: `openssl rand -hex 32`
2. Update `backend.prod.env` (`RADIUS_SECRET`)
3. Update FreeRADIUS `clients.conf`:
   ```bash
   docker compose exec radius vi /etc/raddb/clients.conf
   ```
4. Restart RADIUS:
   ```bash
   docker compose restart radius
   ```
5. Update all NAS devices with new secret
6. Test authentication from each NAS

---

### Database Password Rotation

**Impact:** Temporary connection failure during rotation

**Steps:**
1. Connect to PostgreSQL as admin
2. Change password:
   ```sql
   ALTER USER nms_prod_user WITH PASSWORD 'new_password';
   ```
3. Update `backend.prod.env`
4. Restart backend:
   ```bash
   docker compose restart backend
   ```
5. Verify connections: `curl /health`

---

## Emergency Secret Rotation

If a secret is compromised:

1. **Immediately** rotate the compromised secret
2. Review audit logs for unauthorized access
3. Invalidate all sessions if necessary
4. Notify security team
5. Document incident

---

## Related Documents

- [[Production-Readiness-Statement|Production Readiness]]
- [[Runbook-NOC|NOC Runbook]]
- [[Disaster-Recovery|Disaster Recovery]]
