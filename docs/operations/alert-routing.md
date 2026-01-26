# Alert Routing Matrix

**Version:** 1.0  
**Last Updated:** 2026-01-26  
**Owner**: Operations Team

---

## Overview

This document defines how alerts are routed to different teams and notification channels based on severity, component, and time of day.

---

## Alert Severity Levels

| Severity | Response Time | Escalation | Notification |
|:---------|:------------:|:-----------|:-------------|
| **Critical (P0)** | < 5 min | Immediate | PagerDuty + SMS + Slack |
| **High (P1)** | < 15 min | Within 30min | PagerDuty + Slack |
| **Warning (P2)** | < 1 hour | Within 2 hours | Slack + Email |
| **Info (P3)** | Best effort | N/A | Slack only |

---

## Routing Rules

### By Component

| Component | Primary Team | Secondary | Slack Channel |
|:----------|:-------------|:----------|:--------------|
| **backend** | Backend Team | DevOps | #alerts-backend |
| **rust-engine** | Platform Team | Backend | #alerts-platform |
| **go-engine** | Platform Team | NetOps | #alerts-platform |
| **database** | DBA Team | DevOps | #alerts-database |
| **radius** | NetOps Team | Security | #alerts-radius |
| **infrastructure** | DevOps | All Teams | #alerts-infra |

### By Time of Day

**Business Hours** (08:00 - 18:00 WIB, Mon-Fri):
- All alerts → Slack + Email
- Critical → PagerDuty (on-call)

**After Hours** (18:00 - 08:00 WIB, Weekends):
- Critical/High → PagerDuty only
- Warning/Info → Batched email (next business day)

---

## Alertmanager Configuration

```yaml
# /deployment/prometheus/alertmanager.yml
global:
  resolve_timeout: 5m
  slack_api_url: 'https://hooks.slack.com/services/YOUR/SLACK/WEBHOOK'
  pagerduty_url: 'https://events.pagerduty.com/v2/enqueue'

route:
  receiver: 'default'
  group_by: ['alertname', 'component']
  group_wait: 10s
  group_interval: 5m
  repeat_interval: 3h
  
  routes:
    # Critical alerts → PagerDuty + Slack
    - match:
        severity: critical
      receiver: pagerduty-critical
      continue: true
    
    - match:
        severity: critical
      receiver: slack-critical
    
    # High severity → PagerDuty
    - match:
        severity: high
      receiver: pagerduty-high
      continue: true
    
    - match:
        severity: high
      receiver: slack-high
    
    # Warning → Slack only
    - match:
        severity: warning
      receiver: slack-warning
    
    # Security alerts → Dedicated channel
    - match:
        security: 'true'
      receiver: slack-security

receivers:
  - name: 'default'
    slack_configs:
      - channel: '#alerts-general'
        title: '{{ .GroupLabels.alertname }}'
        text: '{{ range .Alerts }}{{ .Annotations.description }}{{ end }}'
  
  - name: 'pagerduty-critical'
    pagerduty_configs:
      - service_key: 'YOUR_PAGERDUTY_SERVICE_KEY'
        description: '{{ .GroupLabels.alertname }}: {{ .CommonAnnotations.summary }}'
  
  - name: 'pagerduty-high'
    pagerduty_configs:
      - service_key: 'YOUR_PAGERDUTY_SERVICE_KEY'
        description: '{{ .GroupLabels.alertname }}'
  
  - name: 'slack-critical'
    slack_configs:
      - channel: '#alerts-critical'
        color: 'danger'
        title: '🚨 CRITICAL: {{ .GroupLabels.alertname }}'
        text: |
          *Alert*: {{ .CommonAnnotations.summary }}
          *Description*: {{ .CommonAnnotations.description }}
          *Runbook*: {{ .CommonAnnotations.runbook }}
  
  - name: 'slack-high'
    slack_configs:
      - channel: '#alerts-high'
        color: 'warning'
        title: '⚠️ HIGH: {{ .GroupLabels.alertname }}'
  
  - name: 'slack-warning'
    slack_configs:
      - channel: '#alerts-warnings'
        color: 'good'
        title: 'ℹ️ WARNING: {{ .GroupLabels.alertname }}'
  
  - name: 'slack-security'
    slack_configs:
      - channel: '#security-alerts'
        color: 'danger'
        title: '🔒 SECURITY: {{ .GroupLabels.alertname }}'

inhibit_rules:
  # Inhibit warning if critical is firing
  - source_match:
      severity: 'critical'
    target_match:
      severity: 'warning'
    equal: ['alertname', 'instance']
  
  # Inhibit lower severity database alerts if DB is down
  - source_match:
      alertname: 'PostgreSQLDown'
    target_match_re:
      alertname: '^(DatabasePoolSaturation|SlowDatabaseQueries)$'
```

---

## On-Call Rotation

### Primary On-Call (24/7)

| Week | Primary | Secondary | Backup |
|:-----|:--------|:----------|:-------|
| Week 1 | DevOps Lead | Backend Lead | Platform Lead |
| Week 2 | Backend Lead | Platform Lead | DevOps Lead |
| Week 3 | Platform Lead | DevOps Lead | Backend Lead |

**Rotation**: Weekly, starting Monday 00:00 WIB

### Escalation Path

1. **L1**: Primary on-call (0-15 min)
2. **L2**: Secondary on-call (15-30 min)
3. **L3**: Team lead (30-60 min)
4. **L4**: CTO (60+ min or critical incident)

---

## Integration Setup

### PagerDuty

1. Create service in PagerDuty
2. Get integration key
3. Add to Alertmanager config
4. Test with: `amtool alert add test severity=critical`

### Slack

1. Create Slack app
2. Enable Incoming Webhooks
3. Create webhooks for each channel
4. Add to Alertmanager config

---

## Alert Acknowledgement

**SL**: < 5 minutes for critical alerts

**Process**:
1. Acknowledge in PagerDuty
2. Post in Slack thread: "Investigating"
3. Update every 15 minutes until resolved
4. Post resolution + root cause

---

## Metrics

Track alert effectiveness:
- **MTTA** (Mean Time To Acknowledge): < 5 min
- **MTTR** (Mean Time To Resolve): < 1 hour
- **False Positive Rate**: < 10%
- **Alert Fatigue Score**: Monitor ack rate

---

## References

- [Prometheus Alerts](../prometheus/alerts/cniap-alerts.yml)
- [SLO/SLI Definitions](../../slo/service-level-objectives.md)
- [Incident Runbooks](../../runbooks/)
