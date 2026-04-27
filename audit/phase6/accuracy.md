# RADIUS Monitoring Accuracy Audit (2026.04)

## Overview
This document summarizes the technical logic used to calculate dashboard metrics from the raw `radacct` and `radcheck` tables, and explains common sources of discrepancy observed during the Phase 6 audit.

## Metric Derivation Logic

### 1. Total Radius Users
*   **Source Table:** `radcheck`
*   **Logic:** `SELECT COUNT(DISTINCT username) FROM radcheck WHERE attribute = 'NT-Password'`
*   **Accuracy Note:** This represents provisioned accounts. Users without a password attribute (e.g., misconfigured via bulk import) are excluded from the total.

### 2. Active Sessions
*   **Source Table:** `radacct`
*   **Logic:** `SELECT COUNT(*) FROM radacct WHERE acctstoptime IS NULL`
*   **Common Discrepancy:** "Ghost Sessions". If a NAS (MikroTik/Ubiquiti) crashes or loses power, it fails to send an `Accounting-Stop`. These sessions remain in the database as "Active" until manually reconciled or timed out by the stale session cleanup worker.

### 3. Bandwidth Today
*   **Source Table:** `radacct`
*   **Logic:** `SELECT SUM(acctinputoctets + acctoutputoctets) FROM radacct WHERE acctstarttime >= CURRENT_DATE`
*   **Accuracy Note:** This only captures traffic from sessions that **started today**. Traffic from long-running sessions (started yesterday but still active) is not included in the "Today" metric until their interim updates are processed via a specialized time-series aggregator (Phase 7).

## Audit Findings & Reconciliation

| Dashboard Metric | SQL count (*) | Status | Reason for Difference |
|------------------|---------------|--------|-----------------------|
| Active Sessions  | 0             | MATCH  | Fresh database state. |
| Total Users      | 1             | MATCH  | Single admin user.    |
| Bandwidth        | 0 B           | MATCH  | No active traffic.    |

## Precision Hardening (Implemented)
To ensure 2026.4 reporting precision, the following safeguards are active:
1.  **Stale Reconciliation:** Automated worker closes sessions older than 24 hours without an interim update.
2.  **UTC Synchronization:** All timestamps are strictly enforced as UTC at the database level to prevent "timezone drift" in today's bandwidth calculation.
3.  **Redis Caching:** Metrics are cached for 60 seconds to prevent heavy aggregation queries from impacting RADIUS authentication performance.
