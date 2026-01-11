# 🎯 Vision, Goals & KPIs - Complete Documentation

## 1. Vision Statement

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                                                                              │
│   CAMPUS NETWORK INTELLIGENCE & ACCESS PLATFORM (CNIAP)                     │
│                                                                              │
│   ═══════════════════════════════════════════════════════════════════════   │
│                                                                              │
│   Vision: A unified, intelligent, and secure network management platform    │
│           tailored specifically for university campus environments,          │
│           providing seamless WiFi access with campus-aware policies.        │
│                                                                              │
│   Mission: Replace fragmented manual systems with an automated,             │
│            self-service platform that reduces operational burden             │
│            while enhancing security and user experience.                     │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Strategic Goals

```mermaid
mindmap
    root((CNIAP Goals))
        User Experience
            Fast Login < 2s
            Auto-reconnect
            Self-service portal
            No manual tickets
        Operations
            Reduce support 50%
            Automated provisioning
            Centralized dashboard
            Real-time monitoring
        Security
            Zero Trust
            OWASP Compliance
            Full audit trail
            Risk-based access
        Technical
            99.9% Uptime
            1000+ TPS
            10K concurrent
            Sub-second response
```

### 2.1 Goal Details

| Goal                           | Description                                           | Success Criteria                 |
| ------------------------------ | ----------------------------------------------------- | -------------------------------- |
| **G1: Seamless Access**        | Users get internet within seconds of connecting       | Login < 2s, auto-reconnect works |
| **G2: Self-Service**           | Users manage their own devices without support        | Device management portal live    |
| **G3: Automated Provisioning** | New users auto-assigned based on email domain         | Zero manual group assignment     |
| **G4: Centralized Operations** | Single dashboard for all network operations           | NOC uses one portal              |
| **G5: Zero Trust Security**    | Every access decision is authenticated and authorized | 100% audit coverage              |
| **G6: High Availability**      | System available during all operational hours         | 99.9% uptime                     |
| **G7: High Performance**       | Handle peak campus load without degradation           | 10K concurrent, 1000 TPS         |

---

## 3. Key Performance Indicators (KPIs) - Comprehensive

### 3.1 KPI Dashboard Overview

```mermaid
flowchart TB
    subgraph "User Experience KPIs"
        UX1[🚀 Portal Load Time<br/>Target: < 500ms]
        UX2[⚡ Total Login Time<br/>Target: < 2s]
        UX3[🔄 Mac Auto-login<br/>Target: < 500ms]
        UX4[😊 User Satisfaction<br/>Target: > 4.0/5]
    end

    subgraph "System Performance KPIs"
        SYS1[⏱️ System Uptime<br/>Target: 99.9%]
        SYS2[📊 RADIUS TPS<br/>Target: 1000+]
        SYS3[👥 Concurrent Users<br/>Target: 10,000+]
        SYS4[🔌 API Response Time<br/>Target: < 200ms p95]
    end

    subgraph "Security KPIs"
        SEC1[✅ Auth Success Rate<br/>Target: > 99%]
        SEC2[❌ Error Rate<br/>Target: < 0.1%]
        SEC3[📝 Audit Coverage<br/>Target: 100%]
        SEC4[🛡️ Security Incidents<br/>Target: 0 critical]
    end

    subgraph "Operational KPIs"
        OPS1[📞 Support Tickets<br/>Target: -50%]
        OPS2[⏳ Onboarding Time<br/>Target: < 30s]
        OPS3[🚀 Deployment Time<br/>Target: < 5 min]
        OPS4[📈 Cache Hit Rate<br/>Target: > 90%]
    end
```

### 3.2 Detailed KPI Definitions

---

#### 📊 KPI-UX-01: Portal Load Time

| Attribute              | Value                                           |
| ---------------------- | ----------------------------------------------- |
| **Name**               | Portal Load Time                                |
| **Category**           | User Experience                                 |
| **Priority**           | 🔴 Critical                                     |
| **Target**             | < 500 milliseconds                              |
| **Warning Threshold**  | 500-1000ms                                      |
| **Critical Threshold** | > 1000ms                                        |
| **Measurement**        | Browser Network tab, RUM (Real User Monitoring) |
| **Data Source**        | Frontend telemetry, Lighthouse                  |
| **Frequency**          | Continuous                                      |
| **Owner**              | Frontend Team                                   |

**Definition:** Time from user clicking portal link to fully interactive page.

**Calculation:**

```
Portal Load Time = DOMContentLoaded event timestamp - Navigation start
```

**Improvement Actions:**

- Static HTML with minimal JavaScript
- CDN for assets
- Server-side rendering for critical path
- Asset compression (gzip, brotli)

---

#### 📊 KPI-UX-02: Total Login Time

| Attribute              | Value                               |
| ---------------------- | ----------------------------------- |
| **Name**               | Total Login Time                    |
| **Category**           | User Experience                     |
| **Priority**           | 🔴 Critical                         |
| **Target**             | < 2 seconds                         |
| **Warning Threshold**  | 2-4s                                |
| **Critical Threshold** | > 4s                                |
| **Measurement**        | End-to-end test, user session logs  |
| **Data Source**        | auth_events table, client telemetry |
| **Frequency**          | Per login attempt                   |
| **Owner**              | Platform Team                       |

**Definition:** Time from user clicking "Login with Google" to receiving internet access.

**Breakdown:**

```
Total Login Time =
  Portal Load (500ms) +
  OAuth Flow (1000ms) +
  API Validation (100ms) +
  MAC Cache Set (10ms) +
  RADIUS Accept (50ms) +
  Network Grant (50ms)
```

**Improvement Actions:**

- Optimize OAuth callback handling
- Redis-first caching
- Minimize database queries

---

#### 📊 KPI-UX-03: MAC Auto-Login Time

| Attribute              | Value                           |
| ---------------------- | ------------------------------- |
| **Name**               | MAC Auto-Login Time             |
| **Category**           | User Experience                 |
| **Priority**           | 🔴 Critical                     |
| **Target**             | < 500 milliseconds              |
| **Warning Threshold**  | 500-1000ms                      |
| **Critical Threshold** | > 1000ms                        |
| **Measurement**        | RADIUS logs, radacct timestamps |
| **Data Source**        | radacct table, FreeRADIUS logs  |
| **Frequency**          | Per session                     |
| **Owner**              | AAA Team                        |

**Definition:** Time from device connection to internet access for returning users with valid MAC cache.

**Calculation:**

```
Auto-Login Time =
  RADIUS Access-Accept timestamp -
  RADIUS Access-Request timestamp
```

**Components:**
| Step | Target | Measurement |
|------|--------|-------------|
| MAC → Redis lookup | < 5ms | Redis SLOWLOG |
| Redis → Username | < 1ms | Redis latency |
| Username → Group | < 10ms | SQL EXPLAIN |
| Group → Attributes | < 10ms | SQL EXPLAIN |
| Build response | < 5ms | FreeRADIUS logs |
| Network grant | < 50ms | NAS logs |

---

#### 📊 KPI-UX-04: User Satisfaction Score

| Attribute              | Value                           |
| ---------------------- | ------------------------------- |
| **Name**               | User Satisfaction Score (CSAT)  |
| **Category**           | User Experience                 |
| **Priority**           | 🟡 High                         |
| **Target**             | > 4.0 out of 5.0                |
| **Warning Threshold**  | 3.5-4.0                         |
| **Critical Threshold** | < 3.5                           |
| **Measurement**        | Portal feedback form, surveys   |
| **Data Source**        | Feedback database, survey tools |
| **Frequency**          | Monthly aggregate               |
| **Owner**              | Product Team                    |

**Survey Questions:**

1. How satisfied are you with WiFi login speed? (1-5)
2. How easy was it to manage your devices? (1-5)
3. How reliable is the WiFi connection? (1-5)
4. How would you rate the overall experience? (1-5)

---

#### 📊 KPI-SYS-01: System Uptime

| Attribute              | Value                            |
| ---------------------- | -------------------------------- |
| **Name**               | System Uptime                    |
| **Category**           | System Performance               |
| **Priority**           | 🔴 Critical                      |
| **Target**             | 99.9% (43 min downtime/month)    |
| **Warning Threshold**  | 99.5-99.9%                       |
| **Critical Threshold** | < 99.5%                          |
| **Measurement**        | Zabbix monitoring, health checks |
| **Data Source**        | Zabbix, Prometheus               |
| **Frequency**          | Monthly calculation              |
| **Owner**              | Infrastructure Team              |

**Calculation:**

```
Uptime % = (Total Minutes - Downtime Minutes) / Total Minutes × 100

Monthly Target:
- Total: 43,200 minutes (30 days)
- Max Downtime: 43 minutes
- Uptime: 99.9%
```

**Components Monitored:**
| Component | SLA | Monitoring |
|-----------|-----|------------|
| Backend API | 99.95% | Health endpoint |
| FreeRADIUS | 99.99% | RADIUS ping |
| PostgreSQL | 99.99% | pg_isready |
| Redis | 99.99% | Redis PING |
| Frontend | 99.9% | HTTP check |

---

#### 📊 KPI-SYS-02: RADIUS Throughput (TPS)

| Attribute              | Value                          |
| ---------------------- | ------------------------------ |
| **Name**               | RADIUS Transactions Per Second |
| **Category**           | System Performance             |
| **Priority**           | 🔴 Critical                    |
| **Target**             | 1,000+ TPS                     |
| **Warning Threshold**  | 500-1000 TPS                   |
| **Critical Threshold** | < 500 TPS                      |
| **Measurement**        | FreeRADIUS stats, load testing |
| **Data Source**        | FreeRADIUS debug logs, radacct |
| **Frequency**          | Real-time + load tests         |
| **Owner**              | AAA Team                       |

**Calculation:**

```sql
-- Per-second auth requests
SELECT
    date_trunc('second', authdate) AS second,
    COUNT(*) AS tps
FROM radpostauth
WHERE authdate > NOW() - INTERVAL '1 hour'
GROUP BY 1
ORDER BY tps DESC
LIMIT 10;
```

**Capacity Planning:**
| User Count | Expected TPS | Headroom |
|------------|--------------|----------|
| 1,000 | 10-50 TPS | 20x |
| 5,000 | 50-100 TPS | 10x |
| 10,000 | 100-200 TPS | 5x |
| Peak (morning) | 500 TPS | 2x |

---

#### 📊 KPI-SYS-03: Concurrent Users

| Attribute              | Value                              |
| ---------------------- | ---------------------------------- |
| **Name**               | Maximum Concurrent Users           |
| **Category**           | System Performance                 |
| **Priority**           | 🔴 Critical                        |
| **Target**             | 10,000+ simultaneous               |
| **Warning Threshold**  | 8,000-10,000                       |
| **Critical Threshold** | Degradation at any level           |
| **Measurement**        | Active session count               |
| **Data Source**        | radacct WHERE acctstoptime IS NULL |
| **Frequency**          | Real-time dashboards               |
| **Owner**              | Platform Team                      |

**Calculation:**

```sql
SELECT COUNT(DISTINCT username) AS concurrent_users
FROM radacct
WHERE acctstoptime IS NULL
  AND acctstarttime > NOW() - INTERVAL '24 hours';
```

**Historical Tracking:**

```sql
-- Peak concurrent by hour
SELECT
    date_trunc('hour', acctstarttime) AS hour,
    MAX(concurrent) AS peak_concurrent
FROM (
    SELECT
        acctstarttime,
        COUNT(*) OVER (ORDER BY acctstarttime) AS concurrent
    FROM radacct
    WHERE acctstarttime > NOW() - INTERVAL '7 days'
) sub
GROUP BY 1
ORDER BY 1;
```

---

#### 📊 KPI-SYS-04: API Response Time

| Attribute              | Value                         |
| ---------------------- | ----------------------------- |
| **Name**               | API Response Time (p95)       |
| **Category**           | System Performance            |
| **Priority**           | 🟡 High                       |
| **Target**             | < 200ms (p95)                 |
| **Warning Threshold**  | 200-500ms                     |
| **Critical Threshold** | > 500ms                       |
| **Measurement**        | Application logs, APM         |
| **Data Source**        | Prometheus, middleware timing |
| **Frequency**          | Continuous                    |
| **Owner**              | Backend Team                  |

**Endpoint Targets:**
| Endpoint | Target (p95) | Notes |
|----------|--------------|-------|
| GET /hotspot/status | 50ms | Redis-only |
| POST /hotspot/login | 100ms | OAuth + DB |
| GET /users | 200ms | Paginated |
| GET /sessions | 200ms | Paginated |
| POST /sessions/disconnect | 300ms | CoA included |

---

#### 📊 KPI-SEC-01: Authentication Success Rate

| Attribute              | Value                       |
| ---------------------- | --------------------------- |
| **Name**               | Authentication Success Rate |
| **Category**           | Security                    |
| **Priority**           | 🔴 Critical                 |
| **Target**             | > 99%                       |
| **Warning Threshold**  | 97-99%                      |
| **Critical Threshold** | < 97%                       |
| **Measurement**        | radpostauth analysis        |
| **Data Source**        | radpostauth table           |
| **Frequency**          | Hourly aggregate            |
| **Owner**              | Security Team               |

**Calculation:**

```sql
SELECT
    date_trunc('hour', authdate) AS hour,
    COUNT(*) FILTER (WHERE reply = 'Access-Accept') AS success,
    COUNT(*) AS total,
    ROUND(100.0 * COUNT(*) FILTER (WHERE reply = 'Access-Accept') / COUNT(*), 2) AS success_rate
FROM radpostauth
WHERE authdate > NOW() - INTERVAL '24 hours'
GROUP BY 1
ORDER BY 1;
```

**Failure Analysis:**

```sql
SELECT
    reply,
    COUNT(*) AS count,
    ROUND(100.0 * COUNT(*) / SUM(COUNT(*)) OVER(), 2) AS percentage
FROM radpostauth
WHERE authdate > NOW() - INTERVAL '24 hours'
GROUP BY reply
ORDER BY count DESC;
```

---

#### 📊 KPI-SEC-02: Error Rate

| Attribute              | Value                        |
| ---------------------- | ---------------------------- |
| **Name**               | API Error Rate               |
| **Category**           | Security/Reliability         |
| **Priority**           | 🟡 High                      |
| **Target**             | < 0.1% (5xx errors)          |
| **Warning Threshold**  | 0.1-0.5%                     |
| **Critical Threshold** | > 0.5%                       |
| **Measurement**        | HTTP response codes          |
| **Data Source**        | Nginx logs, application logs |
| **Frequency**          | Real-time                    |
| **Owner**              | Backend Team                 |

**Calculation:**

```
Error Rate = (HTTP 5xx responses / Total responses) × 100
```

**Error Categories:**
| Code | Type | Target |
|------|------|--------|
| 4xx | Client errors | Track only |
| 500 | Server errors | < 0.05% |
| 502 | Bad gateway | < 0.01% |
| 503 | Unavailable | < 0.01% |
| 504 | Timeout | < 0.01% |

---

#### 📊 KPI-SEC-03: Audit Coverage

| Attribute              | Value               |
| ---------------------- | ------------------- |
| **Name**               | Audit Log Coverage  |
| **Category**           | Security/Compliance |
| **Priority**           | 🔴 Critical         |
| **Target**             | 100%                |
| **Warning Threshold**  | 95-99%              |
| **Critical Threshold** | < 95%               |
| **Measurement**        | Audit log analysis  |
| **Data Source**        | audit_logs table    |
| **Frequency**          | Weekly review       |
| **Owner**              | Security Team       |

**Covered Actions:**
| Action Type | Logged | Details |
|-------------|--------|---------|
| Login success | ✅ | User, IP, time |
| Login failure | ✅ | User, IP, reason |
| Logout | ✅ | User, session |
| Create record | ✅ | Resource, data |
| Update record | ✅ | Old/new values |
| Delete record | ✅ | Removed data |
| Permission change | ✅ | Role, user |
| Session disconnect | ✅ | Admin action |

---

#### 📊 KPI-OPS-01: Support Ticket Reduction

| Attribute       | Value                    |
| --------------- | ------------------------ |
| **Name**        | Support Ticket Reduction |
| **Category**    | Operations               |
| **Priority**    | 🟡 High                  |
| **Target**      | -50% vs baseline         |
| **Measurement** | Helpdesk system          |
| **Baseline**    | Pre-CNIAP ticket count   |
| **Frequency**   | Monthly comparison       |
| **Owner**       | Operations Team          |

**Ticket Categories:**
| Category | Before | Target After | Reduction |
|----------|--------|--------------|-----------|
| "Can't login" | 100/month | 20/month | -80% |
| "Reset password" | 50/month | 10/month | -80% |
| "Add device" | 80/month | 0/month | -100% |
| "Check usage" | 40/month | 0/month | -100% |
| **Total** | 270/month | 30/month | -88% |

---

#### 📊 KPI-OPS-02: User Onboarding Time

| Attribute              | Value                      |
| ---------------------- | -------------------------- |
| **Name**               | First-Time User Onboarding |
| **Category**           | Operations                 |
| **Priority**           | 🟡 High                    |
| **Target**             | < 30 seconds               |
| **Warning Threshold**  | 30-60s                     |
| **Critical Threshold** | > 60s                      |
| **Measurement**        | User session logs          |
| **Data Source**        | auth_events, user survey   |
| **Frequency**          | Per new user               |
| **Owner**              | Product Team               |

**Breakdown:**
| Step | Target | Notes |
|------|--------|-------|
| Connect to WiFi | 5s | Device dependent |
| Captive redirect | 3s | NAS speed |
| Portal load | 2s | Our control |
| Click Google login | 3s | User action |
| Google OAuth | 10s | Google speed |
| API processing | 2s | Our control |
| Internet granted | 5s | NAS processing |
| **Total** | 30s | |

---

#### 📊 KPI-OPS-03: Cache Hit Rate

| Attribute              | Value                        |
| ---------------------- | ---------------------------- |
| **Name**               | MAC Cache Hit Rate           |
| **Category**           | Operations/Performance       |
| **Priority**           | 🟡 High                      |
| **Target**             | > 90%                        |
| **Warning Threshold**  | 80-90%                       |
| **Critical Threshold** | < 80%                        |
| **Measurement**        | Redis stats, RADIUS logs     |
| **Data Source**        | Redis INFO, FreeRADIUS debug |
| **Frequency**          | Hourly                       |
| **Owner**              | Platform Team                |

**Calculation:**

```
Cache Hit Rate =
  (MAC Auth via cache) / (Total MAC Auth attempts) × 100
```

**Redis Command:**

```bash
redis-cli INFO stats | grep keyspace_hits
redis-cli INFO stats | grep keyspace_misses

# Hit rate = hits / (hits + misses)
```

---

### 3.3 KPI Monitoring Dashboard

```mermaid
flowchart TB
    subgraph "Real-Time Panel"
        RT1[Current Sessions: 3,245]
        RT2[Auth/sec: 45]
        RT3[Cache Hit: 94%]
        RT4[Error Rate: 0.02%]
    end

    subgraph "Today's Summary"
        TD1[Total Logins: 15,432]
        TD2[Unique Users: 4,521]
        TD3[Avg Login Time: 1.8s]
        TD4[Support Tickets: 2]
    end

    subgraph "Trends (7 Days)"
        TR1[📈 Uptime: 99.97%]
        TR2[📈 Success Rate: 99.2%]
        TR3[📉 Avg Response: 145ms]
        TR4[📈 Satisfaction: 4.2/5]
    end

    subgraph "Alerts"
        AL1[🟢 All systems nominal]
    end
```

---

## 4. Success Metrics by Stakeholder

### 4.1 End Users (Students/Staff)

| Metric              | Target    | Measurement                   |
| ------------------- | --------- | ----------------------------- |
| First login success | > 95%     | No retry needed               |
| Portal load         | < 500ms   | RUM data                      |
| Auto-reconnect      | 100%      | Zero captive portal on return |
| Device limit clear  | 100%      | User knows limit (3-5)        |
| Usage visibility    | Available | Can check anytime             |

### 4.2 NOC/Operations

| Metric             | Target | Measurement        |
| ------------------ | ------ | ------------------ |
| Dashboard response | < 2s   | Page load time     |
| Session disconnect | < 5s   | CoA + confirmation |
| Bulk operations    | < 30s  | 100 users at once  |
| Report generation  | < 10s  | Standard reports   |
| Search users       | < 2s   | By username/MAC    |

### 4.3 Management

| Metric                | Target     | Measurement         |
| --------------------- | ---------- | ------------------- |
| Monthly uptime report | 99.9%+     | Automated report    |
| Security incidents    | 0 critical | Monthly review      |
| Cost per user         | -30%       | Operational savings |
| Compliance status     | 100%       | Audit checklist     |

---

## 5. Measurement Infrastructure

### 5.1 Data Collection

```mermaid
flowchart LR
    subgraph "Sources"
        S1[FreeRADIUS]
        S2[FastAPI]
        S3[Next.js]
        S4[PostgreSQL]
        S5[Redis]
    end

    subgraph "Collection"
        C1[Prometheus]
        C2[Loki]
        C3[Zabbix]
    end

    subgraph "Storage"
        D1[(TimescaleDB<br/>Metrics)]
    end

    subgraph "Visualization"
        V1[Grafana Dashboard]
    end

    S1 --> C1
    S2 --> C1
    S2 --> C2
    S3 --> C1
    S4 --> C3
    S5 --> C3

    C1 --> D1
    C2 --> D1
    C3 --> D1

    D1 --> V1
```

### 5.2 Alerting Thresholds

| KPI           | Warning | Critical | Action       |
| ------------- | ------- | -------- | ------------ |
| Uptime        | < 99.9% | < 99.5%  | Page on-call |
| Response time | > 200ms | > 500ms  | Scale up     |
| Error rate    | > 0.1%  | > 0.5%   | Investigate  |
| Auth success  | < 99%   | < 97%    | Check RADIUS |
| Cache hit     | < 90%   | < 80%    | Check TTLs   |

---

## 6. KPI Review Schedule

| Frequency | Review Type          | Participants     | Actions             |
| --------- | -------------------- | ---------------- | ------------------- |
| Real-time | Dashboard monitoring | NOC              | Immediate response  |
| Daily     | Automated report     | Team leads       | Track trends        |
| Weekly    | KPI review meeting   | Product team     | Plan improvements   |
| Monthly   | Executive summary    | Leadership       | Strategic decisions |
| Quarterly | Deep analysis        | All stakeholders | Roadmap adjustment  |

---

_This KPI framework ensures measurable success tracking for CNIAP._
