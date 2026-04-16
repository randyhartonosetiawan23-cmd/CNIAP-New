# Runbook: Security Incident Response

**Severity:** P0 - Critical  
**Service:** All Systems  
**Symptoms:** Unauthorized access, data breach, malware detection

---

## Incident Classification

| Type | Examples |
|:---|:---|
| **Unauthorized Access** | Brute force, credential stuffing, privilege escalation |
| **Data Breach** | Database dump, PII exposure, API data leak |
| **Malware/Intrusion** | Backdoor, cryptominer, ransomware |
| **DDoS Attack** | Traffic flood, resource exhaustion |

---

## Immediate Response (FIRST 15 MINUTES)

### 1. Containment (DO NOT DELAY)
```bash
# Block suspicious IP immediately
docker exec cniap-go-engine go run cmd/xdp_block.go --ip <ATTACKER_IP>

# Disable compromised user account
docker exec cniap-core-backend python -c "
from app.domains.identity.services.user_service import user_service
await user_service.disable_user(username='<COMPROMISED_USER>')
"

# Revoke all sessions if admin account compromised
docker exec cniap-v2-redis redis-cli FLUSHDB
```

### 2. Evidence Collection (CRITICAL - DO BEFORE LOG ROTATION)
```bash
# Preserve logs
mkdir -p /tmp/incident-$(date +%Y%m%d-%H%M)
docker logs cniap-core-backend > /tmp/incident-*/backend.log
docker logs cniap-v2-postgres > /tmp/incident-*/postgres.log
docker exec cniap-v2-postgres pg_dump -U cniap_user db_cniap > /tmp/incident-*/db_snapshot.sql

# Copy to secure location
tar -czf incident-$(date +%Y%m%d-%H%M).tar.gz /tmp/incident-*
# Upload to S3 or secure storage
```

### 3. Notify Stakeholders
```bash
# Send alert
curl -X POST <SLACK_WEBHOOK> -d '{
  "text": "🚨 SECURITY INCIDENT: <description>",
  "channel": "#security-incidents"
}'
```

---

## Investigation (FIRST 30 MINUTES)

### 1. Identify Attack Vector

#### Check Authentication Logs
```bash
docker exec cniap-v2-postgres psql -U cniap_user -d db_cniap -c "
SELECT * FROM admin_login_events 
WHERE occurred_at > NOW() - INTERVAL '1 hour'
AND success = false
ORDER BY occurred_at DESC
LIMIT 50;
"
```

#### Check Audit Logs for Suspicious Activity
```bash
docker exec cniap-v2-postgres psql -U cniap_user -d db_cniap -c "
SELECT * FROM audit_logs 
WHERE timestamp > NOW() - INTERVAL '1 hour'
AND (action LIKE '%delete%' OR severity = 'critical')
ORDER BY timestamp DESC;
"
```

#### Review Access Patterns
```bash
# Unusual access times
docker exec cniap-v2-postgres psql -U cniap_user -d db_cniap -c "
SELECT username, ip_address, COUNT(*) as failed_attempts
FROM admin_login_events 
WHERE occurred_at > NOW() - INTERVAL '24 hours'
AND success = false
GROUP BY username, ip_address
HAVING COUNT(*) > 10
ORDER BY failed_attempts DESC;
"
```

---

## Eradication (AFTER CONTAINMENT)

### 1. Patch Vulnerability
```bash
# If exploit is known
git pull origin production  # Get security patch
docker-compose -f deployment/docker-compose.prod.yml up -d --build

# Force all users to re-authenticate
docker exec cniap-v2-redis redis-cli FLUSHDB
```

### 2. Rotate Credentials
```bash
# Generate new secrets
export NEW_SECRET_KEY=$(openssl rand -base64 32)
export NEW_DB_PASSWORD=$(openssl rand -base64 24)

# Update environment
vim deployment/environments/prod/backend.env

# Restart services
docker-compose -f deployment/docker-compose.prod.yml restart backend
```

### 3. Scan for Backdoors
```bash
# File integrity check
docker exec cniap-core-backend sh -c "
find /app -type f -mtime -1 | while read file; do
  echo \$file: \$(sha256sum \$file)
done
"

# Check for suspicious processes
docker exec cniap-core-backend ps aux | grep -v '(python\|nginx\|uvicorn)'
```

---

## Recovery

### 1. Restore from Backup (IF NEEDED)
```bash
# Stop services
docker-compose -f deployment/docker-compose.prod.yml down

# Restore database to last known good state
docker run --rm -v pgdata:/var/lib/postgresql/data \
  postgres:17 pg_restore -U cniap_user /backup/db_cniap_clean.sql

# Restart
docker-compose -f deployment/docker-compose.prod.yml up -d
```

### 2. Verify Integrity
```bash
# Run security scan
docker run --rm -v $(pwd):/src semgrep/semgrep semgrep --config=p/security-audit /src

# Check for malware
docker run --rm -v $(pwd):/src aquasec/trivy fs /src
```

---

## Post-Incident Actions

### 1. Forensic Report
**Required within 24 hours:**
- Timeline of events
- Attack vector analysis
- Data compromised (if any)
- Remediation steps taken

### 2. Mandatory Security Enhancements
```bash
# Enable MFA for all admin accounts
docker exec cniap-core-backend python scripts/force_mfa.py

# Rotate all API keys
docker exec cniap-core-backend python scripts/rotate_api_keys.py

# Review and update firewall rules
docker exec cniap-go-engine go run cmd/xdp_update.go --block-list=/etc/threat-intel/blocklist.txt
```

### 3. Compliance Reporting
- **ISO 27001**: Document in incident register
- **GDPR** (if PII affected): Notify authorities within 72h
- **User Notification**: If credentials compromised

---

## Escalation

### Severity P0 (Critical)
- **Immediate**: Notify CTO, CEO, Legal
- **Within 1 hour**: External security firm on call
- **Within 4 hours**: Law enforcement (if criminal activity)

### Contact List
- **CTO**: Randy Hartono Setiawan
- **Security Team**: security@campus-nms.local
- **Legal**: legal@campus-nms.local
- **External**: [Security Firm Contact]

---

## Prevention Checklist

Post-incident, implement:
- [ ] Additional firewall rules
- [ ] Enhanced logging
- [ ] Penetration testing
- [ ] Security awareness training
- [ ] Vulnerability scanning automation

---

## Related Documents
- [SECURITY.md](../../SECURITY.md)
- [ADR-0002: eBPF Security](../adr/0002-ebpf-hardware-acceleration.md)
- [Threat Model](../../obsidian/X-Documentation/07-Security/02_Threat_Model_STRIDE.md)
