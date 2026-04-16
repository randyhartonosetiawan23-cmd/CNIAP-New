# Diagram Konteks Sistem (System Context - C4 Level 1)

Memberikan gambaran besar tentang bagaimana CNIAP berinteraksi dengan dunia luar.

```mermaid
C4Context
    title Diagram Konteks Sistem - CNIAP Enterprise (2026)
    
    Person(admin, "Administrator IT", "Mengelola infrastruktur dan kebijakan keamanan.")
    Person(user, "User Kampus", "Mengakses internet dan portal layanan mandiri.")
    
    System(cniap, "CNIAP System", "Platform Manajemen Jaringan Terpadu.\nMenangani Auth, Monitoring, Billing, dan Otomasi.")
    
    System_Ext(net_dev, "Perangkat Jaringan", "Switch, Access Point, Router (Cisco/HPE/Mikrotik).")
    System_Ext(payment, "Payment Gateway", "Midtrans/Xendit untuk pembayaran voucher.")
    System_Ext(email, "Email Service", "SMTP Relay untuk notifikasi dan OTP.")
    System_Ext(identity, "Identity Provider", "LDAP/AD Eksternal (Opsional).")

    Rel(admin, cniap, "Konfigurasi & Monitoring", "HTTPS")
    Rel(user, cniap, "Login & Beli Voucher", "HTTPS")
    
    Rel(cniap, net_dev, "Otomasi & Telemetry", "SSH, SNMP, NETCONF")
    Rel(cniap, payment, "Proses Transaksi", "REST API")
    Rel(cniap, email, "Kirim Notifikasi", "SMTP")
    Rel(cniap, identity, "Sinkronisasi User", "LDAPS")

    UpdateLayoutConfig($c4ShapeInRow="3", $c4BoundaryInRow="1")
```

## 2. Diagram Kontainer (C4 Level 2)
Mendefinisikan kontainer internal sistem dan tanggung jawabnya.

```mermaid
C4Container
    title Container Diagram for CNIAP Enterprise

    Person(admin, "Network Admin", "Uses Dashboard")

    Container_Boundary(nms_boundary, "CNIAP Enterprise") {
        Container(frontend, "Frontend SPA", "Next.js (React)", "User Interface for Admins.")
        Container(backend, "Backend API", "FastAPI (Python)", "Business Logic, API, Billing, Policy.")
        Container(rust_engine, "Rust Engine", "Rust", "High-performance RADIUS handling & SNMP Polling.")
        Container(radius, "FreeRADIUS", "C / Config", "Standard RADIUS Server (proxies to Rust/Backend).")
        Container(scheduler, "Task Scheduler", "TaskIQ", "Scheduled jobs (Billing generation, Reporting).")
        Container(worker, "Async Worker", "TaskIQ", "Background processing (Emails, Heavy calcs).")
        
        ContainerDb(db, "Primary DB", "PostgreSQL (TimescaleDB)", "Stores Users, Billing, Logs, Time-series metric.")
        ContainerDb(redis, "Cache / Broker", "Redis", "Session cache, Task queue.")
        ContainerDb(mq, "Message Queue", "RabbitMQ", "Event bus for decoupling services.")
        
        Container(zabbix, "Zabbix Server", "C/PHP", "Infrastructure Monitoring.")
    }

    Rel(admin, frontend, "Uses", "HTTPS")
    Rel(frontend, backend, "API Calls", "JSON/REST")
    
    Rel(backend, db, "Reads/Writes", "SQL")
    Rel(backend, redis, "Cache/PubSub", "Redis Protocol")
    Rel(backend, mq, "Publishes Events", "AMQP")
    
    Rel(rust_engine, mq, "Consumes RADIUS Events", "AMQP")
    Rel(rust_engine, db, "High-speed Inserts", "SQL")
    
    Rel(radius, backend, "Auth/Acct Webhook (Legacy)", "HTTP")
    Rel(radius, rust_engine, "Auth/Acct (High Perf)", "RLM_REST / FFI")
    
    Rel(scheduler, mq, "Queues Jobs", "AMQP")
    Rel(worker, mq, "Consumes Jobs", "AMQP")
    
    Rel(backend, zabbix, "Syncs Hosts/Checks", "Zabbix API")
```

## 3. Batasan Sistem (System Boundaries)
*   **Internal**: Seluruh logika bisnis, database, dan mesin analitik berada di dalam batas CNIAP.
*   **Eksternal**: Perangkat keras jaringan dan layanan pihak ketiga (Pembayaran, Email) diperlakukan sebagai dependensi eksternal yang tidak dipercaya penuh (Zero Trust).
