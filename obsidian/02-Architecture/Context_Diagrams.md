# System Architecture Overview

## C4 Context Diagram
This diagram shows the Campus NMS in the context of the external systems and users.

```mermaid
C4Context
    title System Context Diagram for Campus NMS

    Person(admin, "Network Admin", "Manages network config, users, and billing.")
    Person(student, "Student/User", "Connects to WiFi/LAN.")

    System(nms, "Campus NMS", "Central Network Management System. Handles Auth, Billing, Monitoring.")

    System_Ext(nas, "NAS (Mikrotik)", "Network Access Server. Enforces access control.")
    System_Ext(pgw, "Payment Gateway", "Process payments (Simulation/Midtrans).")
    System_Ext(email, "SMTP Server", "Sends notifications.")

    Rel(admin, nms, "Configures, Monitors", "HTTPS")
    Rel(student, nas, "Authenticates via", "WiFi/LAN")
    Rel(nas, nms, "RADIUS Auth/Acct Request", "UDP 1812/1813")
    Rel(nms, nas, "CoA / Disconnect", "UDP 3799")
    Rel(nms, pgw, "Verifies Payments", "HTTPS/API")
    Rel(nms, email, "Sends Emails", "SMTP")
```

## C4 Container Diagram
This diagram details the internal containers and their responsibilities.

```mermaid
C4Container
    title Container Diagram for Campus NMS

    Person(admin, "Network Admin", "Uses Dashboard")

    Container_Boundary(nms_boundary, "Campus NMS") {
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
