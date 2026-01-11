# 🎯 Project Overview - Campus Network Intelligence & Access Platform

## 1. Vision Statement

```
┌─────────────────────────────────────────────────────────────────────────┐
│                                                                          │
│   Transform CNIAP into a comprehensive                             │
│                                                                          │
│   ╔═══════════════════════════════════════════════════════════════╗    │
│   ║  Campus Network Intelligence & Access Platform (CNIAP)        ║    │
│   ╚═══════════════════════════════════════════════════════════════╝    │
│                                                                          │
│   Equivalent to:                                                        │
│   SolarWinds NPM + RadiusDesk + daloRADIUS + IPAM + Predictive AI      │
│   Tailored for university/campus environments                          │
│   Now with: Machine Learning-powered Network Intelligence              │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Problem Statement

```mermaid
flowchart LR
    subgraph "Current Problems"
        P1[Manual User Management<br/>Mikrotik User Manager]
        P2[No Campus Context<br/>Generic NMS Tools]
        P3[Scattered Systems<br/>Multiple Dashboards]
        P4[Poor Security<br/>No Zero Trust]
        P5[No Self-Service<br/>High Support Tickets]
    end

    subgraph "CNIAP Solution"
        S1[Automated AAA<br/>FreeRADIUS + OAuth]
        S2[Campus-Aware<br/>Email Domain Policies]
        S3[Unified Platform<br/>Single Dashboard]
        S4[Zero Trust<br/>OWASP Compliant]
        S5[Self-Service Portal<br/>Device Management]
    end

    P1 --> S1
    P2 --> S2
    P3 --> S3
    P4 --> S4
    P5 --> S5
```

---

## 3. Competitive Differentiation

| Feature                     | Zabbix       | daloRADIUS    | Mikrotik UM      | **CNIAP**                       |
| --------------------------- | ------------ | ------------- | ---------------- | ------------------------------- |
| **Monitoring**              | ✅ Excellent | ❌ None       | ❌ None          | ✅ Via Zabbix                   |
| **RADIUS AAA**              | ❌ None      | ✅ Good       | ⚠️ Basic         | ✅ FreeRADIUS                   |
| **Billing**                 | ❌ None      | ✅ Good       | ⚠️ Basic         | ✅ Vouchers + Plans             |
| **Identity**                | ❌ None      | ⚠️ Manual     | ⚠️ Manual        | ✅ **Google OAuth**             |
| **Campus Context**          | ❌ None      | ❌ None       | ❌ None          | ✅ **Email Domain Policies**    |
| **Multi-Vendor**            | ✅ Good      | ❌ None       | ❌ Mikrotik Only | ✅ **Mikrotik/Cisco/Ruijie**    |
| **Self-Service**            | ❌ None      | ⚠️ Limited    | ❌ None          | ✅ **Device Management**        |
| **Security**                | ⚠️ Basic     | ⚠️ Basic      | ⚠️ Basic         | ✅ **Zero Trust/OWASP**         |
| **Modern Stack**            | ✅           | ❌ PHP Legacy | ❌               | ✅ **FastAPI/Next.js**          |
| **Network Intelligence** 🧠 | ❌ None      | ❌ None       | ❌ None          | ✅ **ML Anomaly & Forecasting** |

---

## 4. Core Capabilities

### 4.1 Capability Map

```mermaid
mindmap
    root((CNIAP))
        AAA
            Authentication
                Google OAuth
                Local Auth
                MAC Auto-login
                802.1X
                Voucher
            Authorization
                Email Domain Policies
                RADIUS Profiles
                VLAN Assignment
            Accounting
                Session Tracking
                Usage Analytics
                Bandwidth Monitoring
        Network Management
            IPAM
                Subnets
                VLANs
                IP Allocation
            Topology
                Site/Room/Rack
                Device Discovery
            Automation
                Config Templates
                Mass Deployment
                CoA Operations
        Network Intelligence 🧠
            Anomaly Detection
                User Traffic Anomaly
                AP Behavior Anomaly
                Brute-force Detection
            Profiling & Clustering
                User Segmentation
                Device Behavior
            Capacity Planning
                Traffic Forecasting
                Growth Prediction
            Experience Analytics
                UX Score
                AP Health Score
                SLA Metrics
        Security
            Zero Trust
                RBAC
                MFA
                Session Control
            Audit
                Action Logging
                Auth Events
                Risk Scoring
            Threat Detection
                Suspicious Traffic
                Security Alerts
        User Experience
            Admin Portal
                Dashboard
                Management
            Self-Service
                Device Management
                Usage View
            Hotspot
                Captive Portal
                Fast Login
```

### 4.2 Capability Details

| Domain              | Capability             | Implementation           | Status          |
| ------------------- | ---------------------- | ------------------------ | --------------- |
| **AAA**             | Google OAuth           | OAuth 2.0 + Email Policy | 🔴 Planned      |
| **AAA**             | MAC Auto-login         | Redis Cache              | 🔴 Planned      |
| **AAA**             | RADIUS Profiles        | radgroupreply            | ✅ Working      |
| **AAA**             | Session Control        | radacct + CoA            | ✅ Working      |
| **IPAM**            | Subnet Management      | SQLModel + validation    | ✅ Working      |
| **IPAM**            | IP Allocation          | Next-free algorithm      | ⏳ 80%          |
| **Topology**        | Site/Room/Rack         | Hierarchical model       | ✅ Working      |
| **Automation**      | Config Templates       | Jinja2 + vendor adapters | ⏳ 50%          |
| **Security**        | RBAC                   | Role-based permissions   | ✅ Working      |
| **Security**        | MFA                    | TOTP backend             | ⏳ Backend only |
| **Security**        | Audit Logging          | AuditLog table           | ✅ Working      |
| **Hotspot**         | Captive Portal         | Static + API             | 🔴 Planned      |
| **Intelligence** 🧠 | User Anomaly Detection | IsolationForest + TaskIQ | 📋 Documented   |
| **Intelligence** 🧠 | AP Health Scoring      | Composite scoring        | 📋 Documented   |
| **Intelligence** 🧠 | Capacity Forecasting   | Time-series ML           | 📋 Documented   |
| **Intelligence** 🧠 | Security Alerts        | Rule-based + Anomaly     | 📋 Documented   |

---

## 5. Key Performance Indicators

```mermaid
flowchart TB
    subgraph "User Experience KPIs"
        K1[Portal Load<br/>< 500ms]
        K2[Total Login<br/>< 2s]
        K3[Mac Auto-login<br/>< 500ms]
    end

    subgraph "System KPIs"
        K4[Uptime<br/>99.9%]
        K5[RADIUS TPS<br/>1000+ req/s]
        K6[Concurrent Users<br/>10,000+]
    end

    subgraph "Security KPIs"
        K7[Auth Success Rate<br/>> 99%]
        K8[Error Rate<br/>< 0.1%]
        K9[Audit Coverage<br/>100%]
    end

    subgraph "Operational KPIs"
        K10[Support Tickets<br/>-50%]
        K11[Onboarding Time<br/>< 30s]
        K12[Deployment Time<br/>< 5m]
    end
```

### KPI Details

| Category     | KPI               | Target      | Measurement        |
| ------------ | ----------------- | ----------- | ------------------ |
| **UX**       | Portal load time  | < 500ms     | Browser DevTools   |
| **UX**       | Total login time  | < 2 seconds | End-to-end test    |
| **UX**       | MAC auto-login    | < 500ms     | RADIUS logs        |
| **System**   | Uptime            | 99.9%       | Monitoring alert   |
| **System**   | RADIUS throughput | 1000+ TPS   | Load test          |
| **System**   | Concurrent users  | 10,000+     | Peak session count |
| **Security** | Auth success rate | > 99%       | radpostauth stats  |
| **Security** | API error rate    | < 0.1%      | HTTP 5xx count     |
| **Security** | Audit coverage    | 100%        | All actions logged |
| **Ops**      | Support tickets   | -50%        | Helpdesk system    |
| **Ops**      | First-time access | < 30s       | User survey        |
| **Ops**      | Fresh deployment  | < 5 min     | CI/CD pipeline     |

---

## 6. Technology Stack

```mermaid
flowchart TB
    subgraph "Frontend"
        FE1[Next.js 16]
        FE2[React 19]
        FE3[Tailwind CSS]
        FE4[TypeScript]
    end

    subgraph "Backend"
        BE1[FastAPI 0.124]
        BE2[Python 3.12]
        BE3[SQLModel]
        BE4[Pydantic v2]
    end

    subgraph "AAA"
        AAA1[FreeRADIUS 3.x]
        AAA2[Google OAuth]
    end

    subgraph "Data"
        D1[(TimescaleDB<br/>PostgreSQL 17)]
        D2[(Redis 8.2)]
        D3[RabbitMQ 4.2]
    end

    subgraph "Background"
        BG1[TaskIQ 0.12]
    end

    subgraph "Engines"
        E1[Rust/Actix<br/>NetFlow]
        E2[Go 1.24<br/>Automation]
    end

    subgraph "Analytics Engine 🧠"
        AN1[Pandas + NumPy]
        AN2[Scikit-learn]
        AN3[Joblib]
    end

    subgraph "Monitoring"
        M1[Zabbix 7.0]
    end

    subgraph "Infrastructure"
        I1[Docker Compose]
        I2[Nginx]
    end
```

---

## 7. User Types & Personas

### 7.1 User Matrix

```mermaid
flowchart LR
    subgraph "End Users"
        EU1[👨‍🎓 Mahasiswa<br/>10,000+ users]
        EU2[👨‍🏫 Dosen<br/>500+ users]
        EU3[👷 Staff<br/>200+ users]
        EU4[👤 Tamu<br/>Variable]
    end

    subgraph "Administrators"
        A1[👨‍💼 NOC Admin<br/>5-10 users]
        A2[👨‍💻 Super Admin<br/>2-3 users]
        A3[📊 Viewer<br/>10+ users]
    end

    subgraph "Systems"
        S1[🔌 NAS/AP<br/>100+ devices]
        S2[⚙️ Zabbix<br/>1 instance]
    end
```

### 7.2 Persona Details

| Persona         | Access              | Features                            | Policy                 |
| --------------- | ------------------- | ----------------------------------- | ---------------------- |
| **Mahasiswa**   | @mhs.politala.ac.id | Self-service portal, 3 devices      | 20M/20M, VLAN 20       |
| **Dosen/Staff** | @politala.ac.id     | Self-service, 5 devices             | 50M/50M, VLAN 10       |
| **Tamu**        | External email      | Limited portal, 2 devices           | 5M/5M, VLAN 30, 1 hour |
| **NOC Admin**   | Admin portal        | User mgmt, session control, reports | Full dashboard         |
| **Super Admin** | Admin portal        | All + system config, roles          | Full access            |

---

## 8. Implementation Roadmap (Enterprise Hybrid)

> [!IMPORTANT]
> **Arsitektur Polyglot:** FastAPI (Control Plane) + Go (Network Plane) + Rust (Data Plane)

```mermaid
gantt
    title CNIAP Enterprise Roadmap
    dateFormat  YYYY-MM-DD

    section Phase 0: Foundation ✅
    Docker & Security          :done, p0a, 2025-12-01, 14d
    Database & Redis           :done, p0b, 2025-12-01, 7d

    section Phase 1: AAA Core (FastAPI)
    FreeRADIUS Enhancement     :active, p1a, 2025-12-15, 14d
    Session Management         :p1b, 2025-12-22, 7d
    Voucher System             :p1c, 2025-12-29, 14d

    section Phase 2: Network Plane (Go Engine)
    Go: CoA Disconnect         :crit, p2a, 2026-01-12, 14d
    Go: Zabbix Sync            :crit, p2b, 2026-01-12, 14d
    Go: SNMP Polling           :p2c, 2026-02-02, 14d

    section Phase 3: Hotspot (FastAPI)
    Google OAuth               :p3a, 2026-02-16, 7d
    Captive Portal             :p3b, 2026-02-23, 14d
    Self-Service Portal        :p3c, 2026-03-09, 14d

    section Phase 4: Reporting (TaskIQ)
    Dashboard API              :p4a, 2026-03-23, 14d
    Scheduled Reports          :p4b, 2026-04-06, 7d

    section Phase 5: Data Plane (Rust)
    Rust: NetFlow Parser       :p5a, 2026-04-13, 14d
    Rust: Aggregation          :p5b, 2026-04-27, 14d

    section Phase 6: Intelligence (ML)
    Anomaly Detection          :p6a, 2026-05-18, 14d
    Capacity Forecasting       :p6b, 2026-06-15, 14d
```

### Phase Summary

| Phase | Focus | Engine | Duration | Key Deliverables |
|-------|-------|--------|----------|------------------|
| **0** | Foundation | All | 2 weeks ✅ | Docker, DB, Redis, RabbitMQ |
| **1** | AAA Core | 🐍 FastAPI | 4 weeks | RADIUS, sessions, vouchers |
| **2** | Network Plane | 🔵 Go | 5 weeks | CoA, Zabbix, SNMP |
| **3** | Hotspot | 🐍 FastAPI | 5 weeks | OAuth, portal, self-service |
| **4** | Reporting | 🐍 TaskIQ | 3 weeks | Dashboard, reports |
| **5** | Data Plane | 🦀 Rust | 4 weeks | NetFlow, aggregation |
| **6** | Intelligence | 🐍 ML | 6 weeks | Anomaly, forecasting |

**Total Timeline: ~30 weeks**

---

## 9. Success Criteria

### 9.1 Technical Success

- [ ] RADIUS auth success rate > 99%
- [ ] Portal load time < 500ms
- [ ] MAC auto-login < 500ms
- [ ] System uptime > 99.9%
- [ ] All security controls implemented

### 9.2 Business Success

- [ ] Support tickets reduced by 50%
- [ ] User onboarding time < 30 seconds
- [ ] Zero manual group assignment
- [ ] Full audit trail for compliance

### 9.3 User Success

- [ ] Single sign-on via Google
- [ ] Self-service device management
- [ ] Real-time usage visibility
- [ ] No captive portal on return visits

---

## 10. Project Constraints

| Constraint   | Description                  | Mitigation                |
| ------------ | ---------------------------- | ------------------------- |
| **Timeline** | 3-month MVP target           | Phased delivery           |
| **Budget**   | Open-source stack            | No license costs          |
| **Team**     | Small team (1-3 devs)        | Automation, AI assistance |
| **Hardware** | Existing Mikrotik/Ruijie APs | Standard RADIUS support   |
| **Security** | University compliance        | OWASP ASVS Level 2        |

---

_Next: [02-ARCHITECTURE.md](./02-ARCHITECTURE.md) for detailed system architecture_
