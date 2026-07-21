# Rust Engine — CNIAP Enterprise v1.0.0-RC1

<!-- 2026-07-20 / Update Rust runtime version / rustc 1.96.0 (was 1.93) per `rustc --version` / Documentation accuracy / none -->

High-throughput network analytics engine written in Rust 1.96.0 (Edition 2024).

## Purpose

Handles compute-intensive flow analysis, anomaly detection, and unified telemetry ingestion where Rust's zero-cost abstractions provide critical performance:

| Module | Description |
|--------|-------------|
| `aggregator/` | NetFlow/IPFIX/sFlow data aggregation |
| `analytics/` | Traffic analytics & pattern analysis |
| `anomaly.rs` | ML-based network anomaly detection |
| `prediction.rs` | Traffic prediction & forecasting |
| `sflow/` | sFlow v5 collector & parser |
| `ipfix/` | IPFIX/NetFlow v9/v10 collector |
| `snmp/` | **Full Dynamic SNMP Poller (v1/v2c/v3)** & Trap Receiver |
| `security.rs` | DDoS detection, port scan analysis |
| `websocket.rs` | Real-time WebSocket streaming to frontend |
| `services/` | Business logic services |
| `db/` | TimescaleDB async connection pool |

## Architecture

```
src/
├── main.rs          # Actix-web HTTP server entry point
├── lib.rs           # Library root
├── config.rs        # Configuration (env vars)
├── cache.rs         # Redis cache layer
├── queue.rs         # RabbitMQ consumer/producer
├── metrics.rs       # Prometheus metrics exporter
├── models.rs        # Shared data models
├── anomaly.rs       # Anomaly detection engine
├── prediction.rs    # Traffic prediction
├── security.rs      # Security analysis
├── websocket.rs     # WebSocket real-time push
├── aggregator/      # Flow data aggregation pipeline
├── analytics/       # Traffic analytics
├── sflow/           # sFlow collector
├── ipfix/           # IPFIX/NetFlow collector
├── services/        # Domain services
├── db/              # Database layer (sqlx + TimescaleDB)
└── utils/           # Shared utilities
tests/
└── *.rs             # Integration & unit tests
```

## Communication

- **Backend → Rust Engine**: HTTP REST API (proxied via FastAPI `rust_proxy.py`)
- **Rust Engine → Backend**: RabbitMQ messages (anomaly alerts, aggregated metrics)
- **Frontend → Rust Engine**: WebSocket for real-time flow visualization

## Key Dependencies

- `actix-web 4.13.0` — HTTP framework
- `sqlx 0.8.6` — Async PostgreSQL/TimescaleDB driver
- `dashmap 6.1` — Lock-free concurrent hash map
- `tokio 1.49` — Async runtime

## Build & Run

```bash
# Build (release)
cargo build --release

# Run (requires TimescaleDB + RabbitMQ + Redis)
./target/release/cniap_engine

# Test
cargo test

# Lint
cargo clippy -- -D warnings

# Docker
docker build -t cniap-rust-engine .
```

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `DATABASE_URL` | `postgres://...` | TimescaleDB connection |
| `RABBITMQ_URL` | `amqp://guest:guest@rabbitmq:5672/` | RabbitMQ connection |
| `REDIS_URL` | `redis://redis:6379/0` | Redis connection |
| `HTTP_PORT` | `8001` | HTTP server port |
| `WS_PORT` | `8002` | WebSocket port |
| `LOG_LEVEL` | `info` | Log verbosity |

## Ports

| Port | Protocol | Purpose |
|------|----------|---------|
| 8001 | HTTP | REST API (sFlow analysis, anomaly detection) |
| 8002 | WebSocket | Real-time flow streaming |
| 6343 | UDP | sFlow collector |
| 2055 | UDP | NetFlow/IPFIX collector |
