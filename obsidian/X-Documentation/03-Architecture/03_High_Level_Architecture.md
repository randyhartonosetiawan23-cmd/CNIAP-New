# Arsitektur Tingkat Tinggi & Spesifikasi Antarmuka (High-Level Architecture & Interfaces)

> **Model Arsitektur**: Microservices Hibrida (Hybrid Polyglot Microservices)
> **Pola Komunikasi**: REST (Sync) & AMQP (Async Event-Driven)
> **Diagram Utama**: C4 Container Model (Level 2)

Dokumen ini menjabarkan arsitektur sistem CNIAP secara mendalam, termasuk spesifikasi teknis antarmuka antar-komponen, protokol komunikasi, dan batasan teknologi.

---

## 1. Diagram Kontainer Mendalam (Expanded C4 Container)

```mermaid
C4Container
    title Arsitektur Kontainer Detail - CNIAP Enterprise (v2.2.0)
    
    Container_Boundary(plane_mgmt, "Management Plane") {
        Container(spa, "SPA Frontend", "Next.js 16/React 19", "Admin Dashboard & User Portal.")
        Container(zbx, "Observability", "Zabbix 7.4", "Infrastructure health & alert sync.")
    }

    Container_Boundary(plane_control, "Control Plane") {
        Container(api, "Backend Core API", "FastAPI (Python 3.13)", "Identity (RBAC), AI Model Serving, Orchestrator.")
        Container(policy, "Policy Engine", "Rust/Python", "High-speed policy matching & state.")
        Container(worker, "Async Worker", "TaskIQ", "Post-processing, Report Gen, DB Maintenance.")
        Container(ai, "Adaptive AI", "Python/NumPy", "Predictive Analytics (Holt-Winters).")
    }

    Container_Boundary(plane_data, "Data Plane (Ingestion & Guard)") {
        Container(go_svc, "Go Engine (The Shield)", "Go 1.25.5 + eBPF/XDP", "Hardware Guard, CoA, SNMP Poll, ZTP.")
        Container(rust_svc, "Rust Engine (Analytics)", "Rust 2024", "High-speed Flow ingestion (NetFlow v9).")
        Container(radius, "AAA Service", "FreeRADIUS 3.2", "Hotspot Auth & Accounting (RADIUS).")
    }
    
    Container_Boundary(persistence, "Persistence Layer") {
        ContainerDb(timescale, "Metrics Store", "TimescaleDB", "Telemetry hypertable & audit logs.")
        ContainerDb(redis, "Real-time State", "Redis 7.4", "Session cache & task coordination.")
        ContainerQueue(mq, "Event Bus", "RabbitMQ 4.0", "Internal direct & fanout exchanges.")
    }

    Rel(spa, api, "HTTPS / WSS", "JSON")
    Rel(api, mq, "Publish Events", "AMQP")
    Rel(api, policy, "Update State", "Direct/Cache")
    Rel(api, zbx, "Sync API", "HTTPS")
    
    Rel(mq, go_svc, "Consume Tasks", "AMQP")
    Rel(mq, worker, "Consume Jobs", "AMQP")
    
    Rel(go_svc, timescale, "Bulk Batch", "SQL/Copy")
    Rel(rust_svc, timescale, "Stream Insert", "SQL")
    Rel(radius, timescale, "Audit Log", "SQL")
    Rel(radius, api, "Auth Notify", "HTTP/WebHook")
```

---

## 2. Spesifikasi Antarmuka & Protokol (Interface Specifications)

Setiap panah dalam diagram di atas memiliki spesifikasi teknis yang ketat (*Contract*).

### 2.1 Interface Frontend -> Backend (API Contract)
*   **Protokol**: HTTP/1.1 (Upgrade ke HTTP/2 via Nginx).
*   **Format**: JSON (application/json).
*   **Autentikasi**: Bearer Token (JWT) di Header `Authorization`.
*   **Standar Respon**: [JSend](https://github.com/omniti-labs/jsend) style envelope (`status`, `data`, `message`).
    ```json
    {
      "status": "success",
      "data": { "user_id": 101, "role": "admin" },
      "message": null
    }
    ```

### 2.2 Interface Core -> Engines (Message Bus)
Komunikasi antara Python Core dan Go/Rust Engines bersifat **Asynchronous Event-Driven** melalui RabbitMQ.

*   **Format**: JSON Payload.
*   **Exchange**: `cniap.direct` (Direct routing) untuk Command, `cniap.fanout` untuk Broadcast.
*   **Contoh Command "Putus Koneksi User" (Python -> Go)**:
    *   **Queue**: `cmd.radius.coa`
    *   **Payload**:
        ```json
        {
          "command": "disconnect",
          "target_nas_ip": "192.168.10.5",
          "user_mac": "AA:BB:CC:DD:EE:FF",
          "session_id": "Acct-12345",
          "request_id": "req_xyz789"
        }
        ```

### 2.3 Interface Engines -> Database (Telemetry Write)
Go dan Rust Service melewati API dan menulis langsung ke database untuk performa (*Bypassing ORM*).

*   **Go Engine -> TimescaleDB**:
    *   Menggunakan `pgx` driver (Go) dengan *Copy Protocol* (`COPY commands`) untuk bulk insert ribuan metrik per detik.
*   **Rust Engine -> TimescaleDB**:
    *   Menggunakan `sqlx` (Rust) dengan *Compile-time checked queries*.

---

## 3. Keputusan Teknologi Kunci (Technical Decisions)

### Mengapa Hybrid (Python + Go + Rust)?
*   **Python (FastAPI)**: Kecepatan pengembangan fitur bisnis kompleks (Billing, User Mgmt) sangat tinggi. Ekosistem library sangat matang.
*   **Go**: Model konkurensi (`goroutines`) jauh lebih efisien memori daripada Python `asyncio` untuk mempertahankan ribuan koneksi SNMP/Ping secara bersamaan.
*   **Rust**: Keamanan memori tanpa *Garbage Collector* (GC). Kritis untuk menangkap dan membedah paket NetFlow (UDP) volume tinggi tanpa *latency spikes* akibat GC pause.

### Mengapa RabbitMQ (bukan Kafka)?
*   Kebutuhan CNIAP adalah *Complex Routing* dan *Reliability* (Message Acknowledgement), bukan sekadar throughput log masif (Kafka usecase). Fitur antrian prioritas dan *Dead Letter Exchange* RabbitMQ vital untuk perintah kontrol jaringan.

### Mengapa TimescaleDB (bukan InfluxDB)?
*   Untuk menjaga tumpukan teknologi tetap sederhana (*Operational Simplicity*). TimescaleDB hanyalah ekstensi PostgreSQL, sehingga administrator hanya perlu membackup/manage satu jenis database engine (Postgres) untuk data relasional dan time-series. Data SQL biasa dapat di-JOIN dengan data Time-series.

### Mengapa eBPF/XDP Acceleration?
*   **Performance**: Memungkinkan pemfilteran paket (Drop) dilakukan di level driver NIC sebelum menyentuh kernel stack OS. Ini mengurangi overhead CPU hingga 90% saat terjadi serangan DDoS.
*   **Safety**: Memberikan lapisan pertahanan pertama yang tidak bergantung pada integritas aplikasi userspace.
*   **Automation**: Engine Go dapat memprogram ulang "Shield" ini secara dinamis melalui update BPF Maps.

---

## 4. Batasan Skabilitas (Scalability Limits)

*   **Service Stateless (API/Frontend)**: Skala horizontal tak terbatas. Tambah container di belakang Load Balancer.
*   **Database (Postgres)**: Skala vertikal (CPU/RAM). Arsitektur saat ini menggunakan Single Primary. Untuk skala > 100k user, perlu implementasi *Read Replicas* dan *PgBouncer*.
*   **Message Broker**: RabbitMQ Cluster dapat diimplementasikan untuk HA (High Availability).
