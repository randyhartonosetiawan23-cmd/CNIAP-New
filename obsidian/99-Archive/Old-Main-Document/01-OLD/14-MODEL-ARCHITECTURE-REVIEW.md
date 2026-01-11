# 📊 Analisis Arsitektur Proyek CNIAP

> **Tanggal Analisis:** 2025-12-14
> **Versi:** 1.0

---

## 1. Ringkasan Eksekutif

**CNIAP (Campus Network Intelligence & Access Platform)** adalah platform manajemen jaringan kampus enterprise-grade yang menggabungkan:

| Fitur | Deskripsi |
|-------|-----------|
| **AAA (Authentication, Authorization, Accounting)** | FreeRADIUS + Google OAuth |
| **Network Monitoring** | Integrasi Zabbix 7.0 |
| **Network Intelligence** | Machine Learning untuk anomaly detection |
| **Multi-Vendor Support** | Mikrotik, Cisco, Ruijie |
| **Modern Stack** | FastAPI + Next.js + TimescaleDB |

---

## 2. Arsitektur Polyglot (Multi-Engine)

CNIAP menggunakan **arsitektur polyglot** dengan 3 engine utama yang dioptimalkan untuk domain spesifik:

```mermaid
flowchart TB
    subgraph "Control Plane [Python]"
        FASTAPI[🐍 FastAPI<br/>• API Gateway: 13K req/s<br/>• Business Logic<br/>• ML/Analytics]
        TASKIQ[📋 TaskIQ<br/>• Async Jobs<br/>• Reports<br/>• ML Training]
    end

    subgraph "Network Plane [Go]"
        GO[🔵 Go Engine<br/>• CoA: <100ms<br/>• SNMP: 1000+ devices<br/>• Zabbix Sync]
    end

    subgraph "Data Plane [Rust]"
        RUST[🦀 Rust Engine<br/>• NetFlow: 100K+ flows/s<br/>• Cache: <1ms lookup<br/>• Zero GC pause]
    end

    subgraph "Infrastructure"
        RMQ[RabbitMQ<br/>50K+ msg/s]
        REDIS[(Redis<br/>1M+ ops/s)]
        DB[(TimescaleDB<br/>100K+ inserts/s)]
    end
```

### 2.1 Justifikasi Pemilihan Teknologi

| Engine | Bahasa | Domain | Kelebihan | Target Performance |
|--------|--------|--------|-----------|-------------------|
| **Control Plane** | Python/FastAPI | API, CRUD, ML | Rapid development, ML ecosystem | 13K req/s |
| **Network Plane** | Go | CoA, SNMP, SSH | Goroutines (10K+ concurrent), native UDP | 60K+ conn |
| **Data Plane** | Rust | NetFlow, Cache | Zero-copy parsing, no GC pause | 100K+ flows/s |

---

## 3. Struktur Proyek

```
campus-nms/
├── backend/              # 🐍 FastAPI Control Plane
│   └── app/
│       ├── api/v1/       # REST Endpoints (19 files)
│       ├── models/       # Database Models (37 files)
│       ├── schemas/      # Pydantic Schemas (38 files)
│       ├── services/     # Business Logic (25 files)
│       └── tasks/        # TaskIQ Workers
│
├── go_engine/            # 🔵 Go Network Plane
│   ├── cmd/engine/       # Entry point
│   └── internal/         # RADIUS, SNMP, Zabbix modules (TODO)
│
├── rust_engine/          # 🦀 Rust Data Plane
│   └── src/
│       ├── main.rs       # ✅ Tokio entry
│       ├── netflow.rs    # NetFlow parser (TODO)
│       └── models.rs     # Data models
│
├── frontend/             # 🌐 Next.js 16 + React 19
│   └── src/              # 23 components/pages
│
├── infrastructure/       # 🐳 Docker Compose
│   ├── docker-compose.dev.yml
│   └── docker-compose.services.yml
│
└── obsidian/             # 📚 Documentation
    └── 99-Archive/Old-Main-Document/ # 14 MD files + 4 subdirs
```

---

## 4. Technology Stack

| Layer | Technology | Version | Status |
|-------|------------|---------|--------|
| **Frontend** | Next.js + React | 16.0.7 / 19.2.0 | ✅ Active |
| **Backend** | FastAPI + Python | 0.124.0 / 3.12 | ✅ Active |
| **Database** | TimescaleDB | PostgreSQL 17 | ✅ Active |
| **Cache** | Redis | 8.2 | ✅ Active |
| **Queue** | RabbitMQ | 4.2 | ✅ Active |
| **AAA** | FreeRADIUS | 3.x | ✅ Active |
| **Monitoring** | Zabbix | 7.0 | 🔴 TODO |
| **Go Engine** | Go | 1.25 | 🟡 Partial |
| **Rust Engine** | Rust | 1.91 | 🟡 Partial |

---

## 5. Status Implementasi per Engine

### 5.1 Python/FastAPI (Control Plane) ✅ 85%

| Module | Status |
|--------|--------|
| Core API & Authentication | ✅ Done |
| User/NAS Management | ✅ Done |
| RADIUS Profiles | ✅ Done |
| Policy Engine | ✅ Done |
| Voucher System | 🟡 Partial |
| Session Control → Go | 🔴 TODO |
| Analytics API | 🔴 TODO |
| Zabbix API Bridge | 🔴 TODO |

### 5.2 Go Engine (Network Plane) 🟡 20%

| Module | Status | Priority |
|--------|--------|----------|
| Entry point & Config | ✅ Done | - |
| RabbitMQ Consumer | 🟡 Partial | 🔴 HIGH |
| CoA Disconnect | 🔴 TODO | 🔴 HIGH |
| Zabbix Host Sync | 🔴 TODO | 🔴 HIGH |
| SNMP Polling | 🔴 TODO | 🟡 MED |
| SSH Operations | 📋 Future | 🟢 LOW |

### 5.3 Rust Engine (Data Plane) 🟡 15%

| Module | Status | Priority |
|--------|--------|----------|
| Tokio Entry & Health API | ✅ Done | - |
| NetFlow v5 Parser | 🔴 TODO | 🟡 MED |
| NetFlow v9 Parser | 🔴 TODO | 🟡 MED |
| Pre-aggregation | 🔴 TODO | 🟡 MED |
| Top Talkers | 🔴 TODO | 🟡 MED |
| High-perf Cache | 📋 Future | 🟡 MED |

---

## 6. Inter-Engine Communication

Semua engine berkomunikasi via **RabbitMQ** dengan pattern:

| Queue | Direction | Purpose |
|-------|-----------|---------|
| `go.coa.requests` | FastAPI → Go | CoA commands |
| `go.coa.results` | Go → FastAPI | CoA results |
| `go.zabbix.sync` | Scheduler → Go | Trigger sync |
| `go.zabbix.alerts` | Go → FastAPI | New alerts |
| `rust.flow.stats` | Rust → FastAPI | Collection stats |
| `rust.toptalkers` | Rust → FastAPI | Real-time top N |

```mermaid
sequenceDiagram
    participant API as FastAPI
    participant RMQ as RabbitMQ
    participant GO as Go Engine

    API->>RMQ: go.coa.requests {task_id, action}
    RMQ->>GO: Consume
    GO->>NAS: UDP Disconnect
    GO->>RMQ: go.coa.results {success, latency}
    RMQ->>API: Consume result
```

---

## 7. Roadmap Implementation

| Phase | Focus | Engine | Duration | Status |
|-------|-------|--------|----------|--------|
| **0** | Foundation (Docker, Redis, RabbitMQ) | All | 2 weeks | ✅ Done |
| **1** | AAA Core | 🐍 FastAPI | 4 weeks | 🟡 Active |
| **2** | Network Plane | 🔵 Go | 5 weeks | ⏳ Next |
| **3** | Hotspot Platform | 🐍 FastAPI | 5 weeks | 🔴 TODO |
| **4** | Reporting | 🐍 TaskIQ | 4 weeks | 🔴 TODO |
| **5** | Data Plane | 🦀 Rust | 4 weeks | 🔴 TODO |
| **6** | Intelligence (ML) | 🐍 ML | 6 weeks | 🔴 TODO |

**Total Timeline:** ~30 weeks

---

## 8. Key Performance Targets

| Component | Metric | Target |
|-----------|--------|--------|
| FastAPI | Request throughput | 13K req/s |
| FastAPI | Response latency p95 | <300ms |
| Go Engine | CoA latency | <100ms |
| Go Engine | SNMP polling | 100 devices/10s |
| Rust Engine | NetFlow throughput | 100K flows/s |
| Rust Engine | Cache lookup | <1ms |

---

## 9. Scaling Strategy

| Component | Scaling Type | Trigger | Max Replicas |
|-----------|--------------|---------|--------------|
| FastAPI | Horizontal | Latency >300ms | 5 |
| TaskIQ Worker | Horizontal | Queue >100 | 5 |
| Go Engine | Vertical first | CPU >80% | 2 |
| Rust Engine | Vertical first | Flow drop >1% | 2 |

### Resource Estimation

| Scale | Users | Total RAM |
|-------|-------|-----------|
| Small | 2,000 | ~4GB |
| Medium | 10,000 | ~6GB |
| Large | 20,000 | ~10GB |

---

## 10. Prioritas Pengembangan Selanjutnya

### 🔴 HIGH Priority (Harus segera)

1. **Go Engine: CoA Disconnect** - Agar bisa disconnect user dari NAS
2. **Go Engine: Zabbix Host Sync** - Agar monitoring terintegrasi
3. **Session Management API** - Lihat dan kelola sesi aktif
4. **Voucher Batch Generation** - Generate voucher massal

### 🟡 MEDIUM Priority

1. **Go Engine: SNMP Polling** - Metrics dari network devices
2. **Rust Engine: NetFlow v5 Parser** - Traffic flow collection
3. **Google OAuth Integration** - SSO untuk user kampus

### 🟢 LOW Priority (Phase berikutnya)

1. **Rust Engine: High-perf Cache** - MAC lookup ultra-cepat
2. **Go Engine: SSH Operations** - Config push/backup
3. **ML: Anomaly Detection** - Traffic anomaly detection

---

_Dokumen ini dihasilkan dari analisis struktur dan dokumentasi proyek_
_Last updated: 2025-12-14_
