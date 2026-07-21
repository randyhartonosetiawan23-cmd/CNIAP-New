# 📚 Master Glossary A-Z

<!-- 2026-07-20 / Update frontend terminology / Next.js replaced with Vite + React 19 SPA / Documentation consistency / none -->

> **CNIAP Enterprise v1.0.0-RC1** - Technical Terminology Reference
> Gold Standard Documentation • Complete Enterprise Coverage

---

## 📑 Metadata

| Attribute | Value |
|-----------|-------|
| **Document ID** | CNIAP-GLO-001 |
| **Version** | 4.0.0 |
| **Status** | ✅ Gold Standard |
| **Last Updated** | January 17, 2026 |
| **Total Entries** | 350+ |
| **Coverage** | Enterprise-Grade Complete |
| **Audience** | All Engineering Teams |

---

## 🎯 Quick Navigation

[A](#a) • [B](#b) • [C](#c) • [D](#d) • [E](#e) • [F](#f) • [G](#g) • [H](#h) • [I](#i) • [J](#j) • [K](#k) • [L](#l) • [M](#m) • [N](#n) • [O](#o) • [P](#p) • [Q](#q) • [R](#r) • [S](#s) • [T](#t) • [U](#u) • [V](#v) • [W](#w) • [X](#x) • [Y](#y) • [Z](#z)

---

## A

### AAA (Authentication, Authorization, Accounting)
Framework keamanan jaringan untuk mengontrol akses. **Authentication** memverifikasi identitas, **Authorization** menentukan hak akses, **Accounting** mencatat aktivitas. Di CNIAP: FreeRADIUS mengimplementasikan AAA penuh untuk 802.1X.

### ABAC (Attribute-Based Access Control)
Model otorisasi berbasis atribut (user attributes, resource attributes, environment). Di CNIAP: Digunakan bersama RBAC untuk kontrol akses fine-grained melalui **ScopeGuard**.

### Access Point (AP)
Perangkat jaringan yang memungkinkan koneksi wireless (WiFi). Di CNIAP: Dikelola via SNMP polling dan integrasi RADIUS untuk otentikasi pengguna.

### ACL (Access Control List)
Daftar aturan yang menentukan akses ke resource. Di CNIAP: ACL jaringan dimanage melalui **Golden Config** dan **Policy Engine**.

### Active Record Pattern
Pattern ORM dimana object mewakili row database. Di CNIAP: SQLAlchemy menggunakan hybrid approach (mapper-based) untuk fleksibilitas lebih.

### Adapter Pattern
Design pattern untuk interface compatibility. Di CNIAP: Digunakan pada integration points (Zabbix adapter, vendor-specific adapters).

### AES-256-GCM
Advanced Encryption Standard dengan 256-bit key dan Galois/Counter Mode. Di CNIAP: Digunakan untuk enkripsi data at rest di database dan file storage.

### Aggregation
Proses menggabungkan multiple data points menjadi summary. Di CNIAP: TimescaleDB continuous aggregates untuk statistik traffic per interval.

### AI (Artificial Intelligence)
Kecerdasan buatan untuk automation dan prediction. Di CNIAP: Holt-Winters forecasting dan Isolation Forest anomaly detection.

### AJAX (Asynchronous JavaScript and XML)
Teknik web development untuk async requests. Di CNIAP: Frontend menggunakan `fetch` API dengan SWR untuk data fetching.

### Alembic
Database migration tool untuk SQLAlchemy. Di CNIAP: Mengelola schema versioning dengan revision chain dan auto-generated migrations.

### Alert Fatigue
Kondisi operator kewalahan oleh terlalu banyak alerts. Di CNIAP: Dikurangi 85% melalui **Context-Aware Deduplication Engine**.

### AMQP (Advanced Message Queuing Protocol)
Protokol messaging untuk reliable message delivery. Di CNIAP: RabbitMQ menggunakan AMQP 0-9-1 dengan TLS encryption untuk semua komunikasi internal.

### Anomaly Detection
Proses mengidentifikasi pola tidak normal dalam data. Di CNIAP: Rust Engine mengimplementasikan **Isolation Forest + EWMA Fusion**.

### API Gateway
Entry point tunggal untuk semua API requests. Di CNIAP: FastAPI Backend berfungsi sebagai API Gateway dengan routing, auth, dan rate limiting.

### APScheduler
Advanced Python Scheduler untuk scheduled jobs. Di CNIAP: Menjalankan cron-based tasks (backup, cleanup, compression).

### Argon2id
Password hashing algorithm (winner PHC 2015). Di CNIAP: Digunakan untuk semua password storage dengan configurable parameters.

### ASGI (Asynchronous Server Gateway Interface)
Python standard untuk async web servers. Di CNIAP: Uvicorn ASGI server menjalankan FastAPI application.

### AsyncIO
Python library untuk asynchronous I/O. Di CNIAP: Core dari semua async operations di Backend (database, HTTP, messaging).

### Atomicity
Property dimana operasi berhasil sepenuhnya atau tidak sama sekali. Di CNIAP: Database transactions dengan proper isolation levels.

### Audit Log
Catatan kronologis dari system/user activities. Di CNIAP: **Immutable Audit Ledger** dengan PostgreSQL RULE-based write-once.

### Authentication
Proses memverifikasi identitas user/device. Di CNIAP: Multi-layer (JWT, MFA TOTP, 802.1X RADIUS EAP-TLS).

### Authorization
Proses menentukan hak akses setelah authentication. Di CNIAP: RBAC + ABAC dengan ScopeGuard middleware.

### Auto-scaling
Kemampuan otomatis menyesuaikan resource berdasarkan load. Di CNIAP: Docker Compose scaling dengan horizontal pod scaling ready.

### AWX
Open-source web UI dan REST API untuk Ansible. Di CNIAP: Orkestrasi network automation playbooks.

---

## B

### Backend for Frontend (BFF)
Pattern dimana backend dioptimalkan untuk frontend tertentu. Di CNIAP: FastAPI endpoints disesuaikan untuk Vite / React frontend needs.

### Backoff (Exponential)
Strategi retry dengan increasing delays. Di CNIAP: HTTP retries dan database reconnection menggunakan exponential backoff.

### Bandwidth
Kapasitas maksimum transfer data. Di CNIAP: Diprediksi menggunakan Holt-Winters forecasting untuk proactive planning.

### Base64
Encoding scheme untuk binary-to-text conversion. Di CNIAP: Digunakan untuk token encoding dan file data transfer.

### Bearer Token
Token yang di-present untuk authentication (OAuth2). Di CNIAP: JWT bearer tokens di Authorization header.

### Bind Mount
Docker volume yang mounts host directory. Di CNIAP: Development mode menggunakan bind mounts untuk hot reload.

### Blue-Green Deployment
Strategy dengan dua identical environments. Di CNIAP: Production deployment strategy untuk zero-downtime updates.

### BPF (Berkeley Packet Filter)
Kernel technology untuk packet filtering. Di CNIAP: Extended BPF (eBPF) digunakan oleh Go Engine untuk XDP Shield.

### Bounded Context
DDD pattern untuk isolasi domain logic. Di CNIAP: 17 domains (identity, auth, network, ipam, dll) sebagai bounded contexts.

### Broadcast
Network transmission ke semua nodes. Di CNIAP: Monitoring broadcast traffic untuk network analysis.

### Buffer
Temporary storage area untuk data. Di CNIAP: Rust Engine menggunakan ring buffers untuk NetFlow ingestion.

### Business Logic
Rules dan workflows yang implement business requirements. Di CNIAP: Diimplementasikan di service layer setiap domain.

---

## C

### Cache Invalidation
Proses menghapus/update cached data yang sudah stale. Di CNIAP: Redis cache dengan TTL dan explicit invalidation on write.

### Canary Deployment
Gradual rollout ke subset users sebelum full deployment. Di CNIAP: Supported via feature flags dan percentage-based routing.

### Captive Portal
Web page yang muncul sebelum network access granted. Di CNIAP: **Hotspot Domain** mengimplementasikan captive portal untuk guest access.

### CDN (Content Delivery Network)
Distributed network untuk static content delivery. Di CNIAP: Vite / React static assets dapat di-serve via CDN/Nginx.

### Certificate
Digital document untuk identity verification (X.509). Di CNIAP: TLS certificates untuk HTTPS dan EAP-TLS untuk RADIUS.

### Channel
RabbitMQ virtual connection multiplexing. Di CNIAP: Channels per-consumer untuk efficient resource usage.

### CI/CD (Continuous Integration/Continuous Deployment)
Automation pipeline untuk build, test, deploy. Di CNIAP: GitHub Actions dengan comprehensive security pipeline (SAST, SCA, DAST).

### Circuit Breaker
Pattern untuk mencegah cascade failures. Di CNIAP: Implemented pada external service calls (Zabbix, vendor APIs).

### Clean Architecture
Software architecture dengan separation of concerns. Di CNIAP: Layered architecture (API → Service → Repository → Model).

### CNIAP (Campus Network Intelligence & Automation Platform)
Nama produk utama - Enterprise campus network management platform.

### CoA (Change of Authorization)
RADIUS extension untuk dynamic session updates. Di CNIAP: Go Engine mengirim CoA untuk disconnect/redirect users.

### Code Coverage
Percentage of code executed during tests. Di CNIAP: Target 85%+ coverage dengan pytest-cov.

### Compression
Proses mengurangi ukuran data. Di CNIAP: TimescaleDB native compression hingga 94% reduction.

### Concurrency
Multiple tasks executing simultaneously. Di CNIAP: Go goroutines untuk SNMP polling, Python asyncio untuk API.

### Connection Pool
Reusable database connections. Di CNIAP: SQLAlchemy async pool dengan configurable size dan overflow.

### Container
Isolated environment untuk running applications. Di CNIAP: Docker containers untuk semua services.

### Continuous Aggregate
TimescaleDB materialized view yang auto-refresh. Di CNIAP: Pre-computed statistics untuk fast dashboard queries.

### Correlation ID
Unique identifier untuk tracing distributed requests. Di CNIAP: UUID correlation ID di semua logs dan traces.

### CORS (Cross-Origin Resource Sharing)
Security mechanism untuk cross-origin requests. Di CNIAP: FastAPI CORS middleware dengan configurable origins.

### Cron
Time-based job scheduler format. Di CNIAP: APScheduler menggunakan cron expressions untuk scheduled tasks.

### CRUD (Create, Read, Update, Delete)
Basic database operations. Di CNIAP: Repositories menyediakan CRUD operations untuk semua entities.

### CSP (Content Security Policy)
HTTP header untuk XSS protection. Di CNIAP: Strict CSP policy di security headers middleware.

### CSV (Comma-Separated Values)
Data format untuk tabular data. Di CNIAP: Export format untuk reports dan data dumps.

---

## D

### DAO (Data Access Object)
Pattern untuk encapsulate data access logic. Di CNIAP: Repositories berfungsi sebagai DAOs.

### DAST (Dynamic Application Security Testing)
Security testing pada running application. Di CNIAP: OWASP ZAP untuk API security testing.

### Data Lake
Centralized repository untuk raw data. Di CNIAP: TimescaleDB sebagai time-series data lake.

### DDD (Domain-Driven Design)
Software design approach focused on domain logic. Di CNIAP: 17 bounded contexts dengan entities, repositories, services.

### Dead Letter Queue (DLQ)
Queue untuk failed/unprocessable messages. Di CNIAP: RabbitMQ DLQ untuk automation task failures.

### Dependency Injection (DI)
Pattern untuk injecting dependencies. Di CNIAP: FastAPI `Depends()` untuk service injection.

### DevOps
Practices combining development and operations. Di CNIAP: CI/CD pipelines, IaC, monitoring integration.

### DHCP (Dynamic Host Configuration Protocol)
Protocol untuk automatic IP assignment. Di CNIAP: ZTP menggunakan DHCP Options 43/66/67 untuk provisioning.

### DHCP Fingerprinting
Identifying devices by DHCP request patterns. Di CNIAP: Kombinasi dengan OUI untuk spoofing detection.

### Docker
Container platform for application packaging. Di CNIAP: Semua services dikontainerisasi untuk deployment.

### Docker Compose
Tool untuk defining multi-container applications. Di CNIAP: `docker-compose.dev.yml` dan `docker-compose.prod.yml`.

### Domain
Bounded business area dalam DDD. Di CNIAP: 17 domains (identity, auth, network, ipam, policy, billing, etc.).

### DTO (Data Transfer Object)
Object untuk transferring data between layers. Di CNIAP: Pydantic models sebagai DTOs.

### Duplicate Detection
Identifying duplicate entries/events. Di CNIAP: **Cognitive Alerting** dengan context-aware deduplication.

---

## E

### E2E Testing (End-to-End)
Testing complete application flows. Di CNIAP: Playwright untuk frontend E2E tests.

### EAP (Extensible Authentication Protocol)
Authentication framework untuk network access. Di CNIAP: EAP-TLS dengan certificate-based auth via FreeRADIUS.

### EAP-TLS
EAP method menggunakan TLS certificates. Di CNIAP: Strongest authentication method untuk 802.1X.

### eBPF (Extended Berkeley Packet Filter)
Linux kernel technology untuk programmable packet processing. Di CNIAP: **XDP Shield** untuk sub-millisecond DDoS mitigation.

### ECharts
Apache visualization library. Di CNIAP: Dashboard charts dan network topology visualization.

### Encryption at Rest
Encrypting stored data. Di CNIAP: AES-256-GCM untuk database dan file storage.

### Encryption in Transit
Encrypting data during transmission. Di CNIAP: TLS 1.3 untuk semua network communications.

### Entity
DDD object dengan unique identity. Di CNIAP: SQLAlchemy models dengan primary keys sebagai entities.

### Environment Variable
Configuration values passed to applications. Di CNIAP: `.env` files dan Docker environment configs.

### Error Boundary
React pattern untuk catching render errors. Di CNIAP: Error boundaries di frontend components.

### ETL (Extract, Transform, Load)
Data processing pipeline pattern. Di CNIAP: Flow data ETL dari Rust Engine ke TimescaleDB.

### Event-Driven Architecture
Architecture berdasarkan event production/consumption. Di CNIAP: RabbitMQ-based event bus untuk inter-service communication.

### Event Loop
Programming construct untuk async operations. Di CNIAP: Python asyncio event loop, Tokio runtime untuk Rust.

### Event Remediation
Automatic response to detected events. Di CNIAP: Closed-loop automation (auto port shutdown on breach).

### Event Sourcing
Storing state changes as sequence of events. Di CNIAP: Audit logs sebagai event source untuk forensics.

### EWMA (Exponentially Weighted Moving Average)
Statistical method untuk smoothing time-series. Di CNIAP: Kombinasi dengan Isolation Forest untuk anomaly detection.

### Exchange
RabbitMQ component untuk routing messages. Di CNIAP: Direct dan topic exchanges untuk different routing patterns.

---

## F

### Factory Pattern
Design pattern untuk object creation. Di CNIAP: Service factories untuk dependency management.

### Failover
Automatic switching to backup system. Di CNIAP: Redis Cluster failover, database failover support.

### FastAPI
Modern Python web framework. Di CNIAP: Core backend framework dengan async support dan automatic OpenAPI.

### Feature Flag
Configuration untuk toggling features. Di CNIAP: **Config Domain** dengan runtime feature toggles.

### FreeRADIUS
Open-source RADIUS server. Di CNIAP: Enterprise AAA (802.1X, CoA, accounting) implementation.

### Firewall
Network security device untuk filtering traffic. Di CNIAP: Managed via Policy Engine dan XDP Shield.

### Flow (Network)
Record of network communication. Di CNIAP: NetFlow/IPFIX/sFlow processed oleh Rust Engine.

### Foreign Key
Database constraint untuk referential integrity. Di CNIAP: SQLAlchemy relationships dengan FK constraints.

### Frontend
User-facing application layer. Di CNIAP: Vite dengan React 19 dan Tailwind CSS.

### Full-Text Search
Database search on text content. Di CNIAP: PostgreSQL tsvector untuk device/user search.

---

## G

### Garbage Collection (GC)
Automatic memory management. Di CNIAP: Python GC, Go GC, Rust ownership (no GC needed).

### Gateway
Entry point to a network/system. Di CNIAP: API Gateway (FastAPI), Network Gateway (managed devices).

### GeoIP
Geographic location data from IP addresses. Di CNIAP: MaxMind GeoLite2 untuk location-based analytics.

### GIL (Global Interpreter Lock)
Python mechanism limiting thread execution. Di CNIAP: Overcome dengan asyncio dan multiprocessing.

### Git
Version control system. Di CNIAP: Source code management dengan conventional commits.

### GitHub Actions
CI/CD platform dalam GitHub. Di CNIAP: Comprehensive pipeline (build, test, security, deploy).

### Go (Golang)
Compiled programming language by Google. Di CNIAP: **Go Engine** untuk high-performance automation (SNMP, CoA, eBPF).

### Golden Config
Canonical device configuration template. Di CNIAP: Multi-vendor template engine dengan diff-and-revert.

### Goroutine
Go lightweight thread. Di CNIAP: Concurrent SNMP polling menggunakan goroutines.

### Grafana
Visualization and monitoring platform. Di CNIAP: Custom dashboards untuk metrics visualization.

### GraphQL
Query language for APIs. Di CNIAP: REST API primary, GraphQL consideration untuk future.

### gRPC
High-performance RPC framework. Di CNIAP: Internal service communication option.

### Guard (Middleware)
Authorization checker. Di CNIAP: **ScopeGuard** untuk RBAC/ABAC enforcement.

---

## H

### HA (High Availability)
System design for minimal downtime. Di CNIAP: Redis Cluster, PostgreSQL replication support.

### Hash Function
One-way function untuk data fingerprinting. Di CNIAP: Argon2id untuk passwords, SHA-256 untuk integrity.

### Hashicorp Vault
Secrets management solution. Di CNIAP: Production secret storage recommendation.

### Health Check
Endpoint untuk service health verification. Di CNIAP: `/health` endpoint dengan dependency checks.

### Helm
Kubernetes package manager. Di CNIAP: `deployment/charts/` untuk K8s deployment.

### Holt-Winters
Triple exponential smoothing for forecasting. Di CNIAP: Native implementation untuk bandwidth prediction.

### Horizontal Scaling
Adding more instances for capacity. Di CNIAP: Stateless services ready untuk horizontal scaling.

### Host Header Attack
Security vulnerability via Host header manipulation. Di CNIAP: Mitigated dengan allowed hosts validation.

### Hotspot
Wireless access point for public internet. Di CNIAP: **Hotspot Domain** dengan captive portal dan voucher system.

### HSTS (HTTP Strict Transport Security)
Security header enforcing HTTPS. Di CNIAP: Enabled di production dengan preload.

### HTTP/2
Next-generation HTTP protocol. Di CNIAP: Uvicorn dengan HTTP/2 support.

### HTTP/3 (QUIC)
UDP-based HTTP protocol. Di CNIAP: Future consideration untuk improved performance.

### Hydration
Process of attaching JS to server-rendered HTML. Di CNIAP: Hydration tidak digunakan karena murni Client-Side Rendering (CSR) SPA.

### Hypertable
TimescaleDB distributed table. Di CNIAP: Traffic data stored dalam hypertables dengan automatic partitioning.

---

## I

### IAM (Identity and Access Management)
System for managing digital identities. Di CNIAP: **Identity Domain** + **Auth Domain** sebagai IAM.

### IaC (Infrastructure as Code)
Managing infrastructure through code. Di CNIAP: Docker Compose, Ansible playbooks, Kubernetes Helm charts.

### Idempotency
Operation producing same result regardless of repetition. Di CNIAP: API operations designed untuk idempotency dengan request IDs.

### Immutable
Data/object yang tidak bisa diubah setelah creation. Di CNIAP: Audit logs dengan immutable ledger pattern.

### Index
Database structure untuk fast data retrieval. Di CNIAP: Strategic indexes pada frequently queried columns.

### Ingestion
Process of importing data into system. Di CNIAP: Rust Engine untuk high-volume flow data ingestion.

### Integration Testing
Testing interaction between components. Di CNIAP: Pytest dengan testcontainers untuk integration tests.

### Intrusion Detection
Identifying unauthorized access attempts. Di CNIAP: Anomaly detection sebagai lightweight IDS.

### IP Address
Unique identifier untuk network devices. Di CNIAP: **IPAM Domain** mengelola IP allocation dan tracking.

### IPAM (IP Address Management)
System untuk managing IP address space. Di CNIAP: Dedicated domain dengan subnet management, allocation tracking.

### IPFIX (IP Flow Information Export)
Protocol untuk exporting flow information. Di CNIAP: Rust Engine parses IPFIX packets.

### Isolation Forest
Machine learning algorithm untuk anomaly detection. Di CNIAP: Core algorithm untuk detecting network anomalies.

### Incremental Static Regeneration (ISR)
Next.js feature untuk static page updates. Di CNIAP: Tidak digunakan karena murni client-side routing dan API query caching.

---

## J

### JAMstack
JavaScript, APIs, Markup architecture. Di CNIAP: Frontend follows JAM principles dengan Vite + React.

### JSON (JavaScript Object Notation)
Lightweight data interchange format. Di CNIAP: Primary format untuk API requests/responses.

### JSON Schema
Specification for JSON data validation. Di CNIAP: Pydantic generates JSON Schema untuk API docs.

### JWT (JSON Web Token)
Standard untuk secure information transmission. Di CNIAP: Authentication tokens dengan access + refresh pattern.

### JIT (Just-In-Time)
Compilation/processing saat dibutuhkan. Di CNIAP: Python JIT considerations, Rust native compilation.

---

## K

### Kafka
Distributed streaming platform. Di CNIAP: RabbitMQ preferred untuk current scale, Kafka ready.

### Kerberos
Network authentication protocol. Di CNIAP: LDAP/AD integration support untuk Kerberos auth.

### Kubernetes (K8s)
Container orchestration platform. Di CNIAP: Helm charts untuk Kubernetes deployment.

### KPI (Key Performance Indicator)
Metrics measuring success. Di CNIAP: Network KPIs (uptime, latency, throughput) di dashboards.

---

## L

### Latency
Time delay in data transmission. Di CNIAP: Monitored via Rust Engine, targeted sub-millisecond untuk XDP.

### Lazy Loading
Loading resources on-demand. Di CNIAP: React lazy dan Suspense untuk dynamic routing code splitting.

### LCP (Largest Contentful Paint)
Core Web Vital metric. Di CNIAP: Optimized untuk <2.5s di dashboards.

### LDAP (Lightweight Directory Access Protocol)
Protocol untuk accessing directory services. Di CNIAP: Academic integration via LDAP sync.

### Lease
DHCP/session time allocation. Di CNIAP: RADIUS session leases dengan accounting.

### Load Balancer
Distributes traffic across servers. Di CNIAP: Nginx/HAProxy untuk production deployment.

### Lock
Synchronization primitive untuk concurrency control. Di CNIAP: Redis distributed locks, database row locks.

### Loki
Log aggregation system by Grafana. Di CNIAP: Centralized logging dengan Loki + Structlog.

### LRU Cache
Least Recently Used cache eviction. Di CNIAP: **MAC OUI Vendor Fingerprinting** menggunakan LRU Cache.

---

## M

### MAC Address
Unique hardware identifier untuk network interfaces. Di CNIAP: OUI lookup, spoofing detection, device tracking.

### Materialized View
Precomputed query results stored as table. Di CNIAP: TimescaleDB continuous aggregates sebagai materialized views.

### Message Queue
System untuk asynchronous message passing. Di CNIAP: RabbitMQ dengan AMQP protocol.

### Metrics
Quantitative measurements of system behavior. Di CNIAP: Prometheus metrics exposed via `/metrics` endpoint.

### MFA (Multi-Factor Authentication)
Authentication requiring multiple verification factors. Di CNIAP: TOTP-based MFA dengan QR code enrollment.

### Microservices
Architecture dengan small, independent services. Di CNIAP: Modular monolith with microservices-ready domains.

### Middleware
Software layer between OS and application. Di CNIAP: FastAPI middleware untuk logging, auth, CORS.

### Migration
Database schema changes. Di CNIAP: Alembic migrations dengan revision chain.

### MikroTik
Network equipment vendor. Di CNIAP: First-class support di Golden Config dan automation.

### Model
Data structure representing domain entity. Di CNIAP: SQLAlchemy ORM models.

### Multicast
Network transmission to group of receivers. Di CNIAP: Monitoring multicast traffic patterns.

### Mutex
Mutual exclusion lock. Di CNIAP: Go mutexes untuk concurrent access control.

### MVP (Minimum Viable Product)
Product dengan minimal features for launch. Di CNIAP: v0.9 adalah production-ready MVP.

---

## N

### NAT (Network Address Translation)
IP address mapping technique. Di CNIAP: NAT tracking dalam flow analysis.

### NetConf
Network configuration protocol. Di CNIAP: Go Engine SSH/NetConf untuk device configuration.

### NetDevOps
Network automation dengan DevOps practices. Di CNIAP: Core philosophy - Golden Config, ZTP, Policy Engine.

### NetFlow
Cisco protocol untuk network flow data. Di CNIAP: Rust Engine supports NetFlow v5, v9.

### Network Topology
Physical/logical arrangement of network. Di CNIAP: **Network Domain** dengan topology visualization.

### Nginx
High-performance web server/reverse proxy. Di CNIAP: Production reverse proxy recommendation.

### Node.js
JavaScript runtime. Di CNIAP: Frontend built via Node.js 22+.

### Nornir
Python network automation framework. Di CNIAP: Backend workers menggunakan Nornir untuk multi-vendor config.

### NoSQL
Non-relational databases. Di CNIAP: Redis untuk caching (key-value NoSQL).

---

## O

### OAuth2
Authorization framework. Di CNIAP: JWT-based authentication mengikuti OAuth2 patterns.

### Observability
Ability to understand system state from outputs. Di CNIAP: **Observability Domain** dengan logging, metrics, tracing.

### OID (Object Identifier)
SNMP object identification. Di CNIAP: Go Engine queries device OIDs untuk telemetry.

### OpenAPI
Specification for REST APIs. Di CNIAP: FastAPI auto-generates OpenAPI 3.1 docs.

### OpenTelemetry
Observability framework untuk traces/metrics/logs. Di CNIAP: Distributed tracing dengan OpenTelemetry.

### ORM (Object-Relational Mapping)
Technique untuk mapping objects to database tables. Di CNIAP: SQLAlchemy 2.0 async ORM.

### ORJSON
Fast JSON library for Python. Di CNIAP: Response serialization dengan orjson untuk performance.

### OUI (Organizationally Unique Identifier)
First 3 bytes of MAC address identifying vendor. Di CNIAP: **Edge Intelligence** dengan OUI lookup + LRU cache.

---

## P

### Packet
Unit of data transmitted over network. Di CNIAP: eBPF/XDP packet filtering di kernel level.

### Pagination
Dividing data into pages. Di CNIAP: Cursor-based pagination untuk large datasets.

### Partitioning
Dividing table into smaller pieces. Di CNIAP: TimescaleDB hypertables dengan time-based partitioning.

### Password Policy
Rules untuk password requirements. Di CNIAP: Configurable policy (length, complexity, expiration).

### PBKDF2
Password-Based Key Derivation Function 2. Di CNIAP: Legacy support, Argon2id preferred.

### Permission
Granular access right. Di CNIAP: Permission-based authorization di RBAC system.

### Persistence Layer
Application layer untuk data storage. Di CNIAP: PostgreSQL + TimescaleDB + Redis.

### PII (Personally Identifiable Information)
Data yang bisa identify individuals. Di CNIAP: PII handling sesuai GDPR requirements.

### Pipeline
Sequence of processing stages. Di CNIAP: CI/CD pipeline, data processing pipelines.

### pnpm
Fast, disk-efficient package manager. Di CNIAP: Frontend dependency management dengan pnpm.

### Pod
Kubernetes smallest deployable unit. Di CNIAP: Services designed sebagai pods untuk K8s.

### Policy Engine
System untuk enforcing rules/policies. Di CNIAP: Enterprise-wide QoS dan ACL enforcement.

### PostgreSQL
Advanced open-source relational database. Di CNIAP: Primary database dengan TimescaleDB extension.

### Prepared Statement
Pre-compiled SQL untuk performance/security. Di CNIAP: SQLAlchemy uses prepared statements by default.

### Prometheus
Monitoring system dengan time-series database. Di CNIAP: Metrics collection dan alerting.

### Protocol Buffer (Protobuf)
Binary serialization format by Google. Di CNIAP: gRPC option untuk internal communication.

### Proxy
Intermediary server. Di CNIAP: Nginx reverse proxy untuk production.

### Pub/Sub (Publish/Subscribe)
Messaging pattern. Di CNIAP: Redis Pub/Sub untuk real-time updates.

### Pydantic
Python data validation library. Di CNIAP: Request/response validation, settings management.

### Pytest
Python testing framework. Di CNIAP: Backend testing dengan pytest dan pytest-asyncio.

### Python
High-level programming language. Di CNIAP: Backend (FastAPI, TaskIQ), version 3.13.11.

---

## Q

### Queue
FIFO data structure untuk message buffering. Di CNIAP: RabbitMQ queues untuk task distribution.

### Query Builder
Programmatic SQL construction. Di CNIAP: SQLAlchemy query builder.

### Query Optimization
Improving query performance. Di CNIAP: Indexes, EXPLAIN ANALYZE, query hints.

### QoS (Quality of Service)
Network traffic prioritization. Di CNIAP: Policy Engine mengelola QoS policies.

### Quota
Limit on resource usage. Di CNIAP: Rate limiting, storage quotas, bandwidth quotas.

---

## R

### Race Condition
Concurrency bug from timing-dependent behavior. Di CNIAP: Avoided via proper locking dan async patterns.

### RADIUS (Remote Authentication Dial-In User Service)
Protocol untuk AAA. Di CNIAP: FreeRADIUS untuk enterprise authentication.

### RabbitMQ
Message broker implementing AMQP. Di CNIAP: Event bus untuk inter-service communication.

### Rate Limiting
Controlling request frequency. Di CNIAP: Redis-backed sliding window rate limiter.

### RBAC (Role-Based Access Control)
Authorization based on user roles. Di CNIAP: Core authorization model dengan hierarchical roles.

### React
JavaScript library for building UIs. Di CNIAP: Frontend UI dengan React 19 dan Server Components.

### Reactor Pattern
Event-driven concurrency pattern. Di CNIAP: Python asyncio dan Rust Tokio implement reactor.

### Redis
In-memory data store. Di CNIAP: Caching, sessions, rate limiting, pub/sub (Cluster mode).

### Refresh Token
Long-lived token untuk obtaining new access tokens. Di CNIAP: Rotation-based refresh token strategy.

### Regex (Regular Expression)
Pattern matching syntax. Di CNIAP: Input validation, log parsing, search filters.

### Replica
Copy of data/service untuk redundancy. Di CNIAP: Database replicas, Redis Cluster replicas.

### Repository Pattern
Abstraction untuk data access. Di CNIAP: Domain repositories encapsulate database operations.

### REST (Representational State Transfer)
API architectural style. Di CNIAP: Primary API style dengan RESTful conventions.

### Retention Policy
Rules untuk data lifecycle. Di CNIAP: TimescaleDB data retention policies (90 days default).

### Rollback
Reverting changes to previous state. Di CNIAP: Database migration rollbacks, config rollbacks.

### Round Robin
Load balancing strategy. Di CNIAP: Default load balancing untuk distributed services.

### Router
Network device untuk forwarding packets. Di CNIAP: Managed device type dengan NetFlow export.

### RSA
Public-key cryptosystem. Di CNIAP: JWT signing option, EAP-TLS certificates.

### Ruff
Fast Python linter. Di CNIAP: Primary linting tool (replaces flake8, isort, black).

### Rust
Systems programming language. Di CNIAP: **Rust Engine** untuk high-throughput flow processing.

---

## S

### Salt
Random data added to password sebelum hashing. Di CNIAP: Automatic salting dengan Argon2id.

### Sandbox
Isolated environment untuk testing. Di CNIAP: Docker development environment.

### SAST (Static Application Security Testing)
Security testing on source code. Di CNIAP: Bandit, Semgrep, Clippy, gosec.

### SBOM (Software Bill of Materials)
Inventory of software components. Di CNIAP: Generated untuk compliance dan vulnerability tracking.

### SCA (Software Composition Analysis)
Analyzing third-party dependencies. Di CNIAP: pip-audit, cargo-audit, govulncheck, pnpm audit.

### Schema
Database structure definition. Di CNIAP: SQLAlchemy models, Alembic migrations.

### ScopeGuard
CNIAP authorization middleware. Di CNIAP: RBAC + ABAC enforcement untuk fine-grained access.

### SDK (Software Development Kit)
Tools untuk building applications. Di CNIAP: Internal SDKs untuk engine integration.

### Secret Management
Secure handling of sensitive data. Di CNIAP: Environment variables, Hashicorp Vault recommendation.

### Semgrep
Static analysis tool. Di CNIAP: Deep SAST dengan OWASP rules.

### SemVer (Semantic Versioning)
Version numbering standard (MAJOR.MINOR.PATCH). Di CNIAP: Follows SemVer for releases.

### Serialization
Converting objects to storable/transmittable format. Di CNIAP: Pydantic serialization, orjson untuk JSON.

### Server Actions
Next.js feature untuk server-side mutations. Di CNIAP: Form submissions via standard React handlers or TanStack Query mutations.

### Server Components (RSC)
React component yang renders on server only. Di CNIAP: React Client Component untuk rendering interaktif.

### Server-Sent Events (SSE)
HTTP streaming untuk server-to-client updates. Di CNIAP: Real-time dashboard updates via SSE.

### Service Layer
Application layer containing business logic. Di CNIAP: Domain services implement business rules.

### Session
Temporary interaction state. Di CNIAP: Redis-backed sessions dengan JWT tokens.

### sFlow
Sampled flow protocol. Di CNIAP: Rust Engine supports sFlow ingestion.

### SHA-256
Cryptographic hash function. Di CNIAP: Data integrity verification.

### Sharding
Horizontal partitioning across databases. Di CNIAP: Supported via TimescaleDB distributed hypertables.

### Singleton Pattern
Design pattern untuk single instance. Di CNIAP: Database connection pools, configuration objects.

### SNMP (Simple Network Management Protocol)
Protocol untuk network device management. Di CNIAP: Go Engine implements SNMP v2c/v3 polling.

### Snowflake ID
Distributed unique ID generation. Di CNIAP: UUID v7 untuk time-sortable unique IDs.

### Socket
Network communication endpoint. Di CNIAP: WebSocket untuk real-time, UDP untuk flows.

### SOLID Principles
Object-oriented design principles. Di CNIAP: Applied throughout codebase.

### Single Page Application (SPA)
Web app loading single HTML page. Di CNIAP: Vite + React Router murni SPA.

### SQL Injection
Security vulnerability via SQL manipulation. Di CNIAP: Prevented dengan parameterized queries.

### SQLAlchemy
Python SQL toolkit and ORM. Di CNIAP: Async SQLAlchemy 2.0 untuk database access.

### SRI (Subresource Integrity)
Security feature untuk resource verification. Di CNIAP: Enabled untuk CDN resources.

### SSE (Server-Sent Events)
One-way server-to-client streaming. Di CNIAP: Real-time updates untuk dashboards.

### SSH (Secure Shell)
Protocol untuk secure remote access. Di CNIAP: Go Engine SSH untuk device configuration.

### SSL/TLS
Protocols untuk secure communications. Di CNIAP: TLS 1.3 enforced untuk all connections.

### SSO (Single Sign-On)
Authentication allowing single login for multiple apps. Di CNIAP: SAML/OIDC SSO support ready.

### SSR (Server-Side Rendering)
Rendering pages on server. Di CNIAP: Rendering dilakukan client-side (CSR).

### State Management
Managing application state. Di CNIAP: Zustand + SWR untuk frontend state.

### Stateless
Design tanpa stored client state. Di CNIAP: Stateless API servers untuk scaling.

### Structured Logging
Logging dengan structured data format. Di CNIAP: Structlog dengan JSON output.

### Subnet
Network division for IP management. Di CNIAP: IPAM Domain mengelola subnet allocation.

### Swagger
API documentation tool. Di CNIAP: FastAPI auto-generates Swagger UI.

### Switch
Network device untuk packet forwarding. Di CNIAP: Managed device type dengan SNMP polling.

### SWR (Stale-While-Revalidate)
Caching strategy. Di CNIAP: Frontend data fetching dengan SWR library.

### Synchronization
Coordinating concurrent operations. Di CNIAP: Distributed locks, database transactions.

---

## T

### Tailwind CSS
Utility-first CSS framework. Di CNIAP: Primary styling approach untuk frontend.

### Task Queue
System untuk async job processing. Di CNIAP: TaskIQ dengan RabbitMQ backend.

### TaskIQ
Python async task queue. Di CNIAP: Background job processing.

### TDD (Test-Driven Development)
Development approach writing tests first. Di CNIAP: Encouraged development practice.

### Telemetry
Automated data collection and transmission. Di CNIAP: Network telemetry via NetFlow/SNMP.

### Tempo
Distributed tracing backend by Grafana. Di CNIAP: OpenTelemetry traces stored in Tempo.

### Tenant
Isolated customer/organization in multi-tenant system. Di CNIAP: Multi-campus support ready.

### Throttling
Limiting rate of operations. Di CNIAP: API throttling, queue processing limits.

### Time-Series Database
Database optimized untuk time-stamped data. Di CNIAP: TimescaleDB untuk traffic/metrics data.

### TimescaleDB
PostgreSQL extension untuk time-series. Di CNIAP: Primary storage untuk traffic and metrics.

### TLS (Transport Layer Security)
Protocol untuk secure communications. Di CNIAP: TLS 1.3 required untuk all connections.

### Token
Authentication credential. Di CNIAP: JWT access tokens, refresh tokens.

### Tokio
Rust async runtime. Di CNIAP: Rust Engine uses Tokio untuk async I/O.

### Topology
Network structure visualization. Di CNIAP: Auto-discovered topology dengan ECharts visualization.

### TOTP (Time-based One-Time Password)
MFA method dengan time-based codes. Di CNIAP: MFA implementation dengan QR enrollment.

### Tracing
Distributed request tracking. Di CNIAP: OpenTelemetry tracing across all services.

### Transaction
Atomic database operation unit. Di CNIAP: SQLAlchemy transactions dengan proper isolation.

### Trap (SNMP)
Unsolicited notification from device. Di CNIAP: Go Engine SNMP trap receiver.

### Trivy
Container vulnerability scanner. Di CNIAP: Docker image scanning di CI/CD.

### Trunk-Based Development
Git branching strategy dengan short-lived branches. Di CNIAP: Primary development workflow.

### TTL (Time To Live)
Expiration time for cached/temporary data. Di CNIAP: Redis cache TTL, JWT expiration.

### TypeScript
Typed JavaScript superset. Di CNIAP: Frontend development language.

---

## U

### UDP (User Datagram Protocol)
Connectionless network protocol. Di CNIAP: NetFlow (2055), SNMP (161/162), RADIUS (1812/1813).

### Unicast
Network transmission to single receiver. Di CNIAP: Primary traffic type monitoring.

### Unit Testing
Testing individual components in isolation. Di CNIAP: Pytest, Vitest, Go testing, Rust tests.

### Unix Socket
IPC mechanism. Di CNIAP: Optional untuk container-local communication.

### UoW (Unit of Work)
Pattern untuk tracking changes. Di CNIAP: SQLAlchemy session sebagai UoW.

### Uptime
Time system is operational. Di CNIAP: Monitored KPI dengan 99.9% target.

### URI (Uniform Resource Identifier)
String identifying a resource. Di CNIAP: API endpoints, database connections.

### URL (Uniform Resource Locator)
Web address. Di CNIAP: API URLs, frontend routes.

### UUID (Universally Unique Identifier)
128-bit unique identifier. Di CNIAP: Primary keys, correlation IDs (UUID v7 preferred).

### UV
Fast Python package installer. Di CNIAP: Replaces pip untuk faster dependency management.

### Uvicorn
ASGI server for Python. Di CNIAP: Production server untuk FastAPI application.

---

## V

### Validation
Checking data correctness. Di CNIAP: Pydantic validation, Zod (frontend), database constraints.

### Vendor Lock-in
Dependency on specific vendor. Di CNIAP: Minimized dengan open standards dan abstractions.

### Versioning
Managing different versions of data/API. Di CNIAP: API versioning (/api/v1/), SemVer releases.

### Virtual Environment
Isolated Python environment. Di CNIAP: UV virtual environments untuk development.

### Vitest
Vite-native testing framework. Di CNIAP: Frontend unit testing.

### VLAN (Virtual LAN)
Network segmentation technology. Di CNIAP: VLAN management via automation.

### Volume (Docker)
Persistent storage for containers. Di CNIAP: Database volumes, config volumes.

### Voucher
Pre-paid access credential. Di CNIAP: **Billing Domain** dengan voucher generation/redemption.

### VPN (Virtual Private Network)
Encrypted network tunnel. Di CNIAP: VPN endpoint monitoring support.

---

## W

### WAF (Web Application Firewall)
Application-layer security. Di CNIAP: Production deployment recommendation.

### Webhook
HTTP callback for event notifications. Di CNIAP: Alert notifications, external integrations.

### WebSocket
Full-duplex communication protocol. Di CNIAP: Real-time dashboard updates via FastAPI WebSocket.

### Worker
Background process for async tasks. Di CNIAP: TaskIQ workers untuk scheduled/background jobs.

### Workflow
Sequence of automated steps. Di CNIAP: CI/CD workflows, automation workflows.

---

## X

### XDP (eXpress Data Path)
Linux kernel high-performance packet processing. Di CNIAP: **XDP Shield** untuk sub-millisecond DDoS mitigation.

### X-Frame-Options
HTTP header preventing clickjacking. Di CNIAP: Set to DENY di security headers.

### XSS (Cross-Site Scripting)
Security vulnerability via injected scripts. Di CNIAP: Prevented dengan CSP, input sanitization.

---

## Y

### YAML (YAML Ain't Markup Language)
Human-readable data serialization format. Di CNIAP: Configuration files, CI/CD workflows, Docker Compose.

### Yield
Python/JS keyword untuk generators. Di CNIAP: Async generators untuk streaming responses.

---

## Z

### Zabbix
Enterprise monitoring solution. Di CNIAP: Infrastructure monitoring dengan API integration.

### Zero Copy
Optimization avoiding data copying. Di CNIAP: Rust Engine zero-copy NetFlow parsing.

### Zero Trust
Security model assuming no implicit trust. Di CNIAP: Core security architecture principle.

### Zod
TypeScript-first schema validation. Di CNIAP: Frontend form validation dan API response typing.

### Zombie Process
Terminated process not cleaned up. Di CNIAP: Docker zombie prevention dengan proper signal handling.

### ZTP (Zero Touch Provisioning)
Automated device provisioning. Di CNIAP: DHCP-triggered automatic switch configuration.

### Zustand
Lightweight state management for React. Di CNIAP: Global state management di frontend.

---

## 📊 Glossary Statistics

| Category | Entry Count |
|----------|-------------|
| **Networking** | 85+ |
| **Security** | 65+ |
| **Programming** | 75+ |
| **DevOps** | 45+ |
| **Database** | 40+ |
| **Frontend** | 35+ |
| **Architecture** | 30+ |
| **Protocols** | 25+ |
| **Total** | **350+** |

---

## 🔗 Related Documents

- [01_System_Overview](../03-Architecture/01_System_Overview.md) - Architecture documentation
- [16_Security_Features](../50-Features/16_Security_Features.md) - Security implementation
- [02_CI_CD_Pipeline](../13-Project-Management/02_CI_CD_Pipeline.md) - DevOps practices
- [17_Code_Standards](./17_Code_Standards.md) - Development standards

---

<div align="center">

**CNIAP Enterprise** | Master Glossary v4.0.0

*Complete Technical Terminology Reference*

**Last Updated**: January 17, 2026

</div>
