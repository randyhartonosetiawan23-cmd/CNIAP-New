# Monitoring accuracy cross-check — 2026-04-27

This document defines the **validation matrix** for RADIUS / hotspot / monitoring alignment. Run these checks in a staging environment with live RADIUS accounting and at least one MikroTik NAS.

## 1. RADIUS accounting vs dashboard

| Source | Query / action | UI surface | Match criteria |
|--------|------------------|------------|----------------|
| DB `radacct` (or ORM equivalent) | Sum `acctinputoctets`/`acctoutputoctets` for `username = ?` and open session | `/radius/users/{username}` usage + `/radius/sessions` row | Octets and session id equal within one poll interval |
| `radacct` | `acctstoptime` IS NULL count | `/radius/sessions` KPI "Active Sessions" | Same as `GET /radius/sessions/active` count |

## 2. MikroTik active sessions vs UI

| Source | UI | Match |
|--------|-----|-------|
| RouterOS `/ip hotspot active print` | `/hotspot/sessions`, `/radius/sessions` | Same usernames, NAS-IP, framed-IP |

## 3. Login success / failure logs

| Source | UI | Match |
|--------|-----|-------|
| `radius_log_service` / auth log store | RADIUS dashboard failed-login widget, `/audit` | Count(Access-Reject) in window == dashboard count |

## 4. Bandwidth / SNMP (optional lab)

| Source | UI | Match |
|--------|-----|-------|
| Zabbix item history / Go engine counter delta | `/monitoring/router-bandwidth`, traffic widgets | Same trend direction; absolute delta within collection granularity |

## 5. Device triple (IP / MAC / NAS)

| Source | UI | Match |
|--------|-----|-------|
| `radacct` last row + `Calling-Station-Id` | `/infrastructure/device-access`, session tables | Same triple for same session id |

## Expected vs observed (fill during QA)

| Check | Expected | Observed | Delta / notes |
|-------|----------|----------|----------------|
| Active session count | _TBD_ | _TBD_ | |
| User octets sample | _TBD_ | _TBD_ | |
| Failed logins 24h | _TBD_ | _TBD_ | |

*Root cause playbook:* if delta exists, verify NAS clock skew, duplicate Acct-Session-Id, or UI cache TTL (30s polling on sessions pages).
