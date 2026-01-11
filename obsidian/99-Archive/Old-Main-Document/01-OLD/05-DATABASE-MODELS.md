# 🗃️ Database Models - Complete Documentation

## 1. Database Overview

```mermaid
flowchart TB
    subgraph "TimescaleDB (PostgreSQL 17)"
        subgraph "Master Data"
            U[Users & Auth]
            R[RADIUS]
            T[Topology]
            I[IPAM]
            B[Billing]
        end

        subgraph "Time-Series (Hypertables)"
            TS1[radacct]
            TS2[auth_events]
            TS3[user_session_events]
        end

        subgraph "Audit"
            A1[audit_logs]
            A2[auth_attempts]
        end
    end

    style TS1 fill:#FF9800,color:#fff
    style TS2 fill:#FF9800,color:#fff
    style TS3 fill:#FF9800,color:#fff
```

---

## 2. Entity Relationship Diagram (Complete)

```mermaid
erDiagram
    %% ============================
    %% USER & AUTHENTICATION
    %% ============================

    admin_users ||--o{ admin_sessions : "has"
    admin_users ||--o{ audit_logs : "creates"
    admin_users ||--o{ password_histories : "tracks"
    admin_users }o--|| roles : "assigned to"

    admin_users {
        int id PK
        string username UK
        string email UK
        string password_hash
        string full_name
        int role_id FK
        bool mfa_enabled
        string mfa_secret
        bool is_active
        bool is_locked
        int failed_login_attempts
        datetime last_login
        datetime password_changed_at
        datetime created_at
        datetime updated_at
    }

    roles ||--o{ admin_users : "assigned to"

    roles {
        int id PK
        string name UK
        string description
        json permissions
        bool is_system
        datetime created_at
    }

    admin_sessions {
        int id PK
        int user_id FK
        string session_token UK
        string ip_address
        string user_agent
        datetime expires_at
        bool is_revoked
        datetime created_at
    }

    password_histories {
        int id PK
        int user_id FK
        string password_hash
        datetime created_at
    }

    %% ============================
    %% RADIUS (FreeRADIUS Tables)
    %% ============================

    radcheck {
        int id PK
        string username
        string attribute
        string op
        string value
        string comment
    }

    radreply {
        int id PK
        string username
        string attribute
        string op
        string value
        string comment
    }

    radusergroup {
        int id PK
        string username
        string groupname
        int priority
        string comment
    }

    radgroupcheck {
        int id PK
        string groupname
        string attribute
        string op
        string value
        string comment
    }

    radgroupreply {
        int id PK
        string groupname
        string attribute
        string op
        string value
        string comment
    }

    nas ||--o{ radacct : "logs"

    nas {
        int id PK
        string nasname UK
        string shortname
        string type
        int ports
        string secret
        string server
        string community
        string description
        int site_id FK
        bool is_active
        datetime created_at
    }

    radacct {
        bigint radacctid PK
        string acctsessionid
        string acctuniqueid UK
        string username
        string groupname
        string realm
        string nasipaddress
        string nasportid
        string nasporttype
        datetime acctstarttime
        datetime acctupdatetime
        datetime acctstoptime
        int acctsessiontime
        string acctauthentic
        string connectinfo_start
        string connectinfo_stop
        bigint acctinputoctets
        bigint acctoutputoctets
        string calledstationid
        string callingstationid
        string acctterminatecause
        string servicetype
        string framedprotocol
        string framedipaddress
    }

    radpostauth {
        int id PK
        string username
        string pass
        string reply
        string nasipaddress
        datetime authdate
    }

    %% ============================
    %% RADIUS PROFILES (Abstraction)
    %% ============================

    radius_profiles ||--o{ radius_profile_attributes : "has"

    radius_profiles {
        int id PK
        string name UK
        string description
        string profile_type
        bool is_default
        bool is_active
        datetime created_at
    }

    radius_profile_attributes {
        int id PK
        int profile_id FK
        string attribute
        string op
        string value
        int priority
    }

    %% ============================
    %% HOTSPOT (Minimal)
    %% ============================

    user_oauth_identities ||--o{ access_devices : "owns"
    user_oauth_identities ||--o{ auth_events : "triggers"

    user_oauth_identities {
        int id PK
        string provider
        string subject UK
        string email UK
        string username
        datetime last_login_at
        int risk_score
        bool is_active
        datetime created_at
    }

    access_devices {
        int id PK
        string username FK
        string mac_address
        string device_name
        string device_type
        bool is_trusted
        bool is_blocked
        datetime first_seen_at
        datetime last_seen_at
    }

    auth_events {
        int id PK
        string username
        string event_type
        string provider
        string ip_address
        string device_mac
        int risk_score
        json risk_factors
        datetime timestamp
    }

    %% ============================
    %% TOPOLOGY
    %% ============================

    sites ||--o{ rooms : "contains"
    sites ||--o{ nas : "hosts"
    rooms ||--o{ racks : "contains"

    sites {
        int id PK
        string name
        string code UK
        string category
        string address
        float latitude
        float longitude
        bool is_active
        datetime created_at
    }

    rooms {
        int id PK
        string name
        int floor
        int site_id FK
        string function
        string dimensions
        datetime created_at
    }

    racks {
        int id PK
        string name
        int room_id FK
        int height_u
        int position_x
        int position_y
        datetime created_at
    }

    %% ============================
    %% IPAM
    %% ============================

    vlans ||--o{ subnets : "assigned"
    subnets ||--o{ ip_addresses : "contains"
    subnets ||--o{ ip_ranges : "reserves"

    vlans {
        int id PK
        int vlan_id UK
        string name
        string description
        string category
        int site_id FK
        bool is_active
        datetime created_at
    }

    subnets {
        int id PK
        string network UK
        int prefix_length
        string gateway
        int vlan_id FK
        int parent_id FK
        string description
        string status
        datetime created_at
    }

    ip_addresses {
        int id PK
        string ip_address UK
        int subnet_id FK
        string status
        string mac_address
        string hostname
        string description
        datetime last_seen
        datetime created_at
    }

    ip_ranges {
        int id PK
        int subnet_id FK
        string start_ip
        string end_ip
        string purpose
        string description
    }

    %% ============================
    %% BILLING
    %% ============================

    internet_plans ||--o{ vouchers : "defines"
    internet_plans ||--o{ radius_profiles : "uses"
    voucher_batches ||--o{ vouchers : "generates"

    internet_plans {
        int id PK
        string name UK
        string description
        int speed_up_kbps
        int speed_down_kbps
        bigint quota_bytes
        int validity_days
        decimal price
        string currency
        int profile_id FK
        bool is_active
        datetime created_at
    }

    voucher_batches {
        int id PK
        string name
        int plan_id FK
        int quantity
        int prefix_length
        string created_by
        datetime created_at
    }

    vouchers {
        int id PK
        string code UK
        int plan_id FK
        int batch_id FK
        string status
        string used_by
        datetime used_at
        datetime expires_at
        datetime created_at
    }

    %% ============================
    %% AUTOMATION
    %% ============================

    config_templates ||--o{ config_deployments : "applied via"
    nas ||--o{ config_deployments : "receives"

    config_templates {
        int id PK
        string name UK
        string vendor
        string device_type
        text template_content
        json variables
        string version
        bool is_active
        datetime created_at
    }

    config_deployments {
        int id PK
        int template_id FK
        int nas_id FK
        string status
        text rendered_config
        text result_log
        int deployed_by FK
        datetime deployed_at
        datetime created_at
    }

    %% ============================
    %% POLICY
    %% ============================

    policy_rules ||--o{ policy_scopes : "applies to"

    policy_rules {
        int id PK
        string name UK
        string description
        json conditions
        json actions
        int priority
        bool is_active
        datetime created_at
    }

    policy_scopes {
        int id PK
        int policy_id FK
        string scope_type
        string scope_value
        datetime created_at
    }

    %% ============================
    %% AUDIT
    %% ============================

    audit_logs {
        bigint id PK
        int user_id FK
        string action
        string resource_type
        string resource_id
        json old_values
        json new_values
        string ip_address
        string user_agent
        datetime timestamp
    }
```

---

## 3. Model Categories

### 3.1 Core User & Auth (7 entities)

| Model                 | Purpose                   | Key Fields                            |
| --------------------- | ------------------------- | ------------------------------------- |
| `AdminUser`           | System administrators     | username, email, role_id, mfa_enabled |
| `Role`                | RBAC roles                | name, permissions (JSON)              |
| `AdminSession`        | JWT sessions              | session_token, expires_at             |
| `PasswordHistory`     | Password reuse prevention | password_hash, created_at             |
| `AuthAttempt`         | Failed login tracking     | username, ip_address, attempt_type    |
| `AuditLog`            | Action audit trail        | action, resource_type, old/new_values |
| `UserLocationHistory` | Login locations           | ip_address, geo_country               |

### 3.2 RADIUS (10 entities)

| Model                    | Owner      | Purpose                                  |
| ------------------------ | ---------- | ---------------------------------------- |
| `RadCheck`               | FreeRADIUS | Per-user auth attributes                 |
| `RadReply`               | FreeRADIUS | Per-user reply attributes                |
| `RadUserGroup`           | FreeRADIUS | User → Group mapping                     |
| `RadGroupCheck`          | FreeRADIUS | Group check attributes                   |
| `RadGroupReply`          | FreeRADIUS | Group reply attributes (bandwidth, VLAN) |
| `RadAcct`                | FreeRADIUS | Session accounting (TimescaleDB)         |
| `RadPostAuth`            | FreeRADIUS | Auth attempt logs                        |
| `NAS`                    | CNIAP      | Network Access Servers                   |
| `RadiusProfile`          | CNIAP      | High-level profile abstraction           |
| `RadiusProfileAttribute` | CNIAP      | Profile → Attribute mapping              |

### 3.3 Hotspot (3 entities - Minimal)

| Model               | Purpose                   | Key Fields                  |
| ------------------- | ------------------------- | --------------------------- |
| `UserOAuthIdentity` | Google OAuth link         | email, username, risk_score |
| `AccessDevice`      | User's registered devices | mac_address, is_trusted     |
| `AuthEvent`         | Security audit            | event_type, risk_score      |

### 3.4 Topology (4 entities)

| Model          | Purpose            | Key Fields                |
| -------------- | ------------------ | ------------------------- |
| `Site`         | Campus/building    | name, code, address       |
| `Room`         | Room within site   | name, floor, function     |
| `Rack`         | Equipment rack     | height_u, position        |
| `TopologyLink` | Device connections | source, target, link_type |

### 3.5 IPAM (4 entities)

| Model       | Purpose          | Key Fields                |
| ----------- | ---------------- | ------------------------- |
| `Vlan`      | VLAN definitions | vlan_id, name, category   |
| `Subnet`    | IP subnets       | network, gateway, vlan_id |
| `IPAddress` | Individual IPs   | ip_address, status, mac   |
| `IPRange`   | Reserved ranges  | start_ip, end_ip, purpose |

### 3.6 Billing (5 entities)

| Model                | Purpose             | Key Fields                |
| -------------------- | ------------------- | ------------------------- |
| `InternetPlan`       | Service plans       | name, speed, quota, price |
| `VoucherBatch`       | Voucher generation  | quantity, plan_id         |
| `Voucher`            | Individual vouchers | code, status, used_at     |
| `Invoice`            | Billing records     | amount, status            |
| `PaymentTransaction` | Payment records     | gateway, transaction_id   |

### 3.7 Automation (2 entities)

| Model              | Purpose            | Key Fields               |
| ------------------ | ------------------ | ------------------------ |
| `ConfigTemplate`   | Device templates   | vendor, template_content |
| `ConfigDeployment` | Deployment history | status, result_log       |

### 3.8 Policy (2 entities)

| Model         | Purpose            | Key Fields              |
| ------------- | ------------------ | ----------------------- |
| `PolicyRule`  | JSON Logic rules   | conditions, actions     |
| `PolicyScope` | Rule applicability | scope_type, scope_value |

### 3.9 Analytics & Intelligence (18 entities)

| Model                         | Purpose                  | Key Fields                           |
| ----------------------------- | ------------------------ | ------------------------------------ |
| `AnalyticsModelRegistry`      | ML model metadata        | model_name, version, algorithm       |
| `AnalyticsUserDailyUsage`     | User traffic aggregation | username, usage_date, bytes          |
| `AnalyticsUserAnomaly`        | User traffic anomaly     | username, score, is_anomaly          |
| `AnalyticsApHourlyStats`      | AP traffic per hour      | nas_id, timestamp_hour, client_count |
| `AnalyticsVlanDailyStats`     | VLAN traffic per day     | vlan_id, stats_date, bytes           |
| `AnalyticsPeakPatterns`       | Peak usage patterns      | entity_type, hour, day_of_week       |
| `AnalyticsApHealth`           | AP health metrics        | nas_id, error_rate, health_status    |
| `AnalyticsApAnomaly`          | AP behavior anomaly      | nas_id, score, anomaly_type          |
| `AnalyticsApScore`            | AP composite score       | nas_id, health_score, grade          |
| `AnalyticsUserProfile`        | User clustering          | username, cluster_label, pattern     |
| `AnalyticsDeviceBehavior`     | Device behavior          | mac_address, behavior_score          |
| `AnalyticsAuthFailures`       | Auth failure analysis    | username, failure_count, is_brute    |
| `AnalyticsSecurityAlerts`     | Security alerts          | alert_type, severity, entity         |
| `AnalyticsSuspiciousTraffic`  | Suspicious traffic       | username, suspicion_score            |
| `AnalyticsDeviceAvailability` | Device uptime            | nas_id, uptime_percentage            |
| `AnalyticsSlaMetrics`         | SLA calculations         | entity_type, mtbf, mttr              |
| `AnalyticsCapacityForecast`   | Capacity predictions     | entity_type, threshold_reach_date    |
| `AnalyticsUxScore`            | User experience score    | entity_type, ux_score, ux_grade      |

> **See:** [13-ANALYTICS-ENGINE.md](./13-ANALYTICS-ENGINE.md) for complete schema and implementation.

---

## 4. Index Strategy

### 4.1 High-Traffic Tables

```sql
-- radacct (Most queried)
CREATE INDEX idx_radacct_username ON radacct(username);
CREATE INDEX idx_radacct_nasip ON radacct(nasipaddress);
CREATE INDEX idx_radacct_start ON radacct(acctstarttime DESC);
CREATE INDEX idx_radacct_session ON radacct(acctsessionid);
CREATE INDEX idx_radacct_active ON radacct(username)
    WHERE acctstoptime IS NULL;

-- mac_auth_cache (Redis, but if SQL backup)
CREATE INDEX idx_mac_cache ON mac_auth_cache(mac_address, ssid);
CREATE INDEX idx_mac_cache_active ON mac_auth_cache(mac_address)
    WHERE is_active = true AND expires_at > NOW();

-- auth_events (Security queries)
CREATE INDEX idx_auth_username ON auth_events(username, timestamp DESC);
CREATE INDEX idx_auth_ip ON auth_events(ip_address, timestamp DESC);
CREATE INDEX idx_auth_risk ON auth_events(risk_score)
    WHERE risk_score >= 70;
```

### 4.2 Time-Series Optimization (TimescaleDB)

```sql
-- Convert to hypertables
SELECT create_hypertable('radacct', 'acctstarttime');
SELECT create_hypertable('auth_events', 'timestamp');
SELECT create_hypertable('audit_logs', 'timestamp');

-- Retention policies
SELECT add_retention_policy('radacct', INTERVAL '12 months');
SELECT add_retention_policy('auth_events', INTERVAL '90 days');
SELECT add_retention_policy('audit_logs', INTERVAL '2 years');

-- Continuous aggregates for analytics
CREATE MATERIALIZED VIEW daily_usage_stats
WITH (timescaledb.continuous) AS
SELECT
    time_bucket('1 day', acctstarttime) AS day,
    username,
    COUNT(*) AS session_count,
    SUM(acctinputoctets) AS total_bytes_in,
    SUM(acctoutputoctets) AS total_bytes_out,
    SUM(acctsessiontime) AS total_duration
FROM radacct
GROUP BY day, username
WITH NO DATA;

SELECT add_continuous_aggregate_policy('daily_usage_stats',
    start_offset => INTERVAL '2 days',
    end_offset => INTERVAL '1 hour',
    schedule_interval => INTERVAL '1 hour');
```

---

## 5. Data Ownership Summary

```mermaid
flowchart TB
    subgraph "CNIAP FastAPI Owns"
        A1[admin_users]
        A2[roles]
        A3[sites/rooms/racks]
        A4[vlans/subnets/ips]
        A5[internet_plans]
        A6[vouchers]
        A7[config_templates]
        A8[policy_rules]
        A9[audit_logs]
        A10[user_oauth_identities]
        A11[access_devices]
        A12[auth_events]
    end

    subgraph "FreeRADIUS Owns"
        B1[radcheck]
        B2[radreply]
        B3[radgroupcheck]
        B4[radgroupreply]
        B5[radacct]
        B6[radpostauth]
    end

    subgraph "Shared (CNIAP writes, RADIUS reads)"
        C1[radusergroup]
        C2[nas]
    end
```

---

_This documentation ensures complete visibility into all 65+ database entities._
