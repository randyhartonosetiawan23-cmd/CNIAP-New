# Disaster Recovery

## CNIAP Enterprise Recovery Procedures

**Last Updated:** 2026-12-25  
**RTO Target:** < 30 minutes  
**RPO Target:** < 1 hour

---

## Recovery Scenarios

### Scenario 1: Database Failure

**RTO:** 15 minutes (failover) | 4 hours (restore from backup)

**Prevention:**
- Daily automated backups
- Streaming replication to standby

**Recovery Steps:**

1. **Check if failover is possible:**
   ```bash
   # Check standby status
   docker exec db psql -U postgres -c "SELECT pg_is_in_recovery();"
   ```

2. **Promote standby (if available):**
   ```bash
   docker exec db pg_ctl promote -D /var/lib/postgresql/data
   ```

3. **Restore from backup (if no standby):**
   ```bash
   # Stop services
   docker compose down

   # Restore latest backup
   pg_restore -h localhost -U postgres -d db_campus_nms backup_latest.dump

   # Start services
   docker compose up -d
   ```

---

### Scenario 2: Complete Container Host Failure

**RTO:** 30 minutes

**Recovery Steps:**

1. Provision new host (or activate standby)
2. Clone repository:
   ```bash
   git clone https://github.com/.../Campus-Network-Management-System.git
   ```
3. Restore configuration:
   ```bash
   # Restore env files from secure backup
   cp /backup/backend.prod.env infrastructure/environments/
   ```
4. Restore database:
   ```bash
   # Pull and start DB first
   docker compose up -d db
   pg_restore -h localhost -d db_campus_nms latest.dump
   ```
5. Start all services:
   ```bash
   docker compose -f infrastructure/docker-compose.prod.yml up -d
   ```
6. Verify health checks

---

### Scenario 3: Ransomware/Security Breach

**RTO:** 4 hours

**Recovery Steps:**

1. **Isolate** affected systems immediately
2. **Assess** scope of breach
3. **Notify** security team and stakeholders
4. **Restore** from known-good backup (pre-breach)
5. **Rotate** all secrets
6. **Review** audit logs
7. **Document** incident

---

## Backup Strategy

### Automated Backups

| Data | Frequency | Retention | Location |
|------|-----------|-----------|----------|
| PostgreSQL | Daily | 30 days | S3/Secure storage |
| Configuration | On change | 90 days | Git + Secrets Manager |
| Audit Logs | Real-time | 2 years | ELK/Centralized logging |

### Manual Backup Command

```bash
# Database
docker exec db pg_dump -U nms_user db_campus_nms > backup_$(date +%Y%m%d).sql

# Compress
gzip backup_$(date +%Y%m%d).sql

# Upload to secure storage
aws s3 cp backup_$(date +%Y%m%d).sql.gz s3://campus-nms-backups/
```

---

## Recovery Validation

After any recovery:

- [ ] `/health` returns 200
- [ ] `/health/engines` shows all healthy
- [ ] Test user login
- [ ] Test RADIUS authentication
- [ ] Verify audit logs are writing
- [ ] Check data integrity (spot checks)

---

## Contact List

| Role | Name | Contact |
|------|------|---------|
| System Owner | [Name] | [Email/Phone] |
| DBA | [Name] | [Email/Phone] |
| Security | [Name] | [Email/Phone] |
| Network | [Name] | [Email/Phone] |

---

## Related Documents

- [[Production-Readiness-Statement|Production Readiness]]
- [[Runbook-NOC|NOC Runbook]]
- [[Secret-Rotation|Secret Rotation]]
