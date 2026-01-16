# Rust Engine Architecture
## High-Performance Flow Analytics & Processing

> **Version**: 2.2.0  
> **Last Updated**: 17 Januari 2026  
> **Location**: `/rust_engine/`  
> **Tests**: 54+ unit tests passing

---

## 1. Overview

Rust Engine adalah layanan mikro **ultra-high-performance** yang menangani pemrosesan data throughput tinggi:
- **NetFlow/IPFIX Processing**: Line-rate flow collection
- **sFlow Analysis**: Packet sampling analytics
- **Anomaly Detection**: Real-time traffic anomaly detection
- **Zero-Cost Abstractions**: Memory safety without runtime overhead

### Technology Stack

| Component | Technology | Version |
|-----------|------------|---------|
| **Language** | Rust | 1.92.0 |
| **Async Runtime** | Tokio | Latest |
| **Serialization** | Serde | Latest |
| **Metrics** | Prometheus | Latest |
| **Queue** | lapin (AMQP) | Latest |

---

## 2. Capabilities

### 2.1 NetFlow v5 Collector

Mengumpulkan data flow dari router Cisco (legacy).

| Feature | Implementation | Performance |
|---------|----------------|-------------|
| **UDP Listener** | Port 2055 | Non-blocking |
| **Packet Parsing** | Binary decode | < 1µs/packet |
| **Field Extraction** | src/dst IP, ports, bytes | Complete |
| **Batching** | Database insert | 1000 records/batch |

```rust
// NetFlow v5 header parsing
#[repr(C, packed)]
pub struct NetFlowV5Header {
    pub version: u16,      // 5
    pub count: u16,        // Flow count
    pub sys_uptime: u32,   // Milliseconds since boot
    pub unix_secs: u32,    // Current seconds
    pub unix_nsecs: u32,   // Current nanoseconds
    pub flow_seq: u32,     // Flow sequence number
    pub engine_type: u8,   // Type of flow-switching engine
    pub engine_id: u8,     // Slot number
    pub sampling: u16,     // Sampling mode and interval
}
```

### 2.2 NetFlow v9 Collector

Mengumpulkan data flow dengan template-based format.

| Feature | Implementation | Performance |
|---------|----------------|-------------|
| **Template Management** | HashMap | O(1) lookup |
| **Options Template** | Supported | Interface names |
| **Data Records** | Variable length | Flexible |
| **Flow Set Types** | Template, Data, Options | Complete |

```rust
// NetFlow v9 template storage
pub struct TemplateCache {
    templates: HashMap<(u32, u16), Template>,
    expiry: Duration,
}

impl TemplateCache {
    pub fn get(&self, source_id: u32, template_id: u16) -> Option<&Template> {
        self.templates.get(&(source_id, template_id))
    }
    
    pub fn insert(&mut self, source_id: u32, template_id: u16, template: Template) {
        self.templates.insert((source_id, template_id), template);
    }
}
```

### 2.3 sFlow v5 Collector

Mengumpulkan packet sampling data.

| Feature | Implementation | Performance |
|---------|----------------|-------------|
| **UDP Listener** | Port 6343 | Non-blocking |
| **Flow Sample** | Parsed | Packet headers |
| **Counter Sample** | Parsed | Interface stats |
| **Extended Data** | Switch, Router, Gateway | Complete |

```
┌─────────────────────────────────────────────────┐
│               sFlow v5 Datagram                 │
├─────────────────────────────────────────────────┤
│  Version (5)                                    │
│  Agent Address (IP)                             │
│  Sub-agent ID                                   │
│  Sequence Number                                │
│  Uptime                                         │
│  Number of Samples                              │
├─────────────────────────────────────────────────┤
│  ┌─────────────────────────────────────────┐   │
│  │ Sample 1: Flow Sample                    │   │
│  │ - Sequence number                        │   │
│  │ - Source ID (port)                       │   │
│  │ - Sampling rate                          │   │
│  │ - Sample pool                            │   │
│  │ - Drops                                  │   │
│  │ - Input/Output interface                 │   │
│  │ - Flow Records (Raw packet header)       │   │
│  └─────────────────────────────────────────┘   │
│  ┌─────────────────────────────────────────┐   │
│  │ Sample 2: Counter Sample                 │   │
│  │ - Sequence number                        │   │
│  │ - Source ID                              │   │
│  │ - Counter Records (Interface stats)      │   │
│  └─────────────────────────────────────────┘   │
└─────────────────────────────────────────────────┘
```

### 2.4 IPFIX Collector

Mengumpulkan flow data dengan IETF standard format.

| Feature | Implementation | Performance |
|---------|----------------|-------------|
| **UDP/TCP** | Both supported | Reliable option |
| **Templates** | Information Elements | IANA registry |
| **Enterprise Fields** | Vendor-specific | Extensible |

### 2.5 Prometheus Metrics Export

Mengekspor metrics ke Prometheus untuk monitoring.

| Metric | Type | Description |
|--------|------|-------------|
| `netflow_packets_total` | Counter | Total packets received |
| `netflow_bytes_total` | Counter | Total bytes processed |
| `netflow_flows_total` | Counter | Total flows processed |
| `sflow_samples_total` | Counter | Total sFlow samples |
| `anomaly_detections_total` | Counter | Anomalies detected |
| `processing_latency_seconds` | Histogram | Processing latency |

### 2.6 Anomaly Detection (EWMA)

Deteksi anomali traffic menggunakan Exponentially Weighted Moving Average.

| Feature | Implementation | Description |
|---------|----------------|-------------|
| **EWMA Algorithm** | α = 0.3 | Weighted average |
| **Threshold** | 3σ | Standard deviation |
| **Detection Types** | Volume, Rate, Pattern | Multiple heuristics |
| **Alert Generation** | RabbitMQ | Real-time alerts |

```rust
// EWMA anomaly detection
pub struct EwmaDetector {
    alpha: f64,          // Smoothing factor
    mean: f64,           // Current EWMA
    variance: f64,       // Variance estimate
    threshold_sigma: f64, // Number of standard deviations
}

impl EwmaDetector {
    pub fn update(&mut self, value: f64) -> Option<Anomaly> {
        // Update EWMA
        let delta = value - self.mean;
        self.mean += self.alpha * delta;
        self.variance = (1.0 - self.alpha) * (self.variance + self.alpha * delta * delta);
        
        // Check for anomaly
        let sigma = self.variance.sqrt();
        if (value - self.mean).abs() > self.threshold_sigma * sigma {
            return Some(Anomaly {
                value,
                expected: self.mean,
                deviation: (value - self.mean) / sigma,
                timestamp: Utc::now(),
            });
        }
        None
    }
}
```

---

## 3. Architecture

### 3.1 Project Structure

```
rust_engine/
├── src/
│   ├── main.rs              # Entry point
│   ├── lib.rs               # Library exports
│   ├── config.rs            # Configuration
│   ├── error.rs             # Error types
│   ├── collectors/
│   │   ├── mod.rs
│   │   ├── netflow_v5.rs    # NetFlow v5 collector
│   │   ├── netflow_v9.rs    # NetFlow v9 collector
│   │   ├── sflow.rs         # sFlow collector
│   │   └── ipfix.rs         # IPFIX collector
│   ├── processors/
│   │   ├── mod.rs
│   │   ├── flow_processor.rs
│   │   └── aggregator.rs
│   ├── analytics/
│   │   ├── mod.rs
│   │   ├── anomaly.rs       # EWMA anomaly detection
│   │   └── statistics.rs    # Flow statistics
│   ├── metrics/
│   │   ├── mod.rs
│   │   └── prometheus.rs    # Prometheus exporter
│   └── storage/
│       ├── mod.rs
│       ├── database.rs      # TimescaleDB
│       └── queue.rs         # RabbitMQ
├── tests/
│   ├── collectors_test.rs
│   ├── processors_test.rs
│   └── analytics_test.rs
├── Cargo.toml
├── clippy.toml
├── rustfmt.toml
└── Dockerfile
```

### 3.2 Data Flow Pipeline

```
┌─────────────────────────────────────────────────────────────┐
│                    NETWORK DEVICES                           │
│  ┌─────────┐  ┌─────────┐  ┌─────────┐  ┌─────────┐        │
│  │ Router  │  │ Switch  │  │Firewall │  │  Core   │        │
│  │NetFlow  │  │ sFlow   │  │ IPFIX   │  │NetFlowV9│        │
│  └────┬────┘  └────┬────┘  └────┬────┘  └────┬────┘        │
└───────┼────────────┼────────────┼────────────┼──────────────┘
        │            │            │            │
        ▼            ▼            ▼            ▼
┌─────────────────────────────────────────────────────────────┐
│                      RUST ENGINE                             │
│                                                              │
│  ┌──────────────────── COLLECTORS ──────────────────────┐   │
│  │                                                       │   │
│  │  ┌───────────┐  ┌───────────┐  ┌───────────┐        │   │
│  │  │ NetFlow   │  │  sFlow    │  │  IPFIX    │        │   │
│  │  │ Collector │  │ Collector │  │ Collector │        │   │
│  │  │ :2055     │  │ :6343     │  │ :4739     │        │   │
│  │  └─────┬─────┘  └─────┬─────┘  └─────┬─────┘        │   │
│  │        │              │              │               │   │
│  └────────┼──────────────┼──────────────┼───────────────┘   │
│           │              │              │                    │
│           └──────────────┼──────────────┘                    │
│                          ▼                                   │
│  ┌──────────────────── PROCESSORS ──────────────────────┐   │
│  │                                                       │   │
│  │  ┌───────────────────────────────────────────────┐   │   │
│  │  │              Flow Processor                    │   │   │
│  │  │  - Parse binary data                          │   │   │
│  │  │  - Normalize fields                           │   │   │
│  │  │  - Enrich with metadata                       │   │   │
│  │  └───────────────────┬───────────────────────────┘   │   │
│  │                      │                               │   │
│  └──────────────────────┼───────────────────────────────┘   │
│                         │                                    │
│           ┌─────────────┼─────────────┐                     │
│           ▼             ▼             ▼                     │
│  ┌─────────────┐ ┌─────────────┐ ┌─────────────┐           │
│  │  TimescaleDB│ │  Anomaly    │ │ Prometheus  │           │
│  │   Storage   │ │  Detection  │ │   Metrics   │           │
│  └─────────────┘ └──────┬──────┘ └─────────────┘           │
│                         │                                    │
│                         ▼                                    │
│                  ┌─────────────┐                            │
│                  │  RabbitMQ   │                            │
│                  │   Alerts    │                            │
│                  └─────────────┘                            │
│                                                              │
└─────────────────────────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────┐
│                       BACKEND                                │
│  ┌─────────────────────────────────────────────────────┐    │
│  │  FastAPI consumes alerts, serves dashboards         │    │
│  └─────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────┘
```

---

## 4. Test Coverage

| Module | Tests | Status |
|--------|-------|--------|
| `collectors/netflow_v5` | 12 | ✅ PASS |
| `collectors/netflow_v9` | 10 | ✅ PASS |
| `collectors/sflow` | 8 | ✅ PASS |
| `collectors/ipfix` | 6 | ✅ PASS |
| `processors/flow` | 7 | ✅ PASS |
| `analytics/anomaly` | 5 | ✅ PASS |
| `metrics/prometheus` | 4 | ✅ PASS |
| `storage` | 2 | ✅ PASS |
| **Total** | **54+** | ✅ **ALL PASS** |

---

## 5. Configuration

### 5.1 Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `NETFLOW_PORT` | NetFlow UDP port | `2055` |
| `SFLOW_PORT` | sFlow UDP port | `6343` |
| `IPFIX_PORT` | IPFIX UDP port | `4739` |
| `DATABASE_URL` | TimescaleDB connection | Required |
| `RABBITMQ_URL` | RabbitMQ connection | Required |
| `METRICS_PORT` | Prometheus metrics port | `9090` |
| `EWMA_ALPHA` | EWMA smoothing factor | `0.3` |
| `EWMA_THRESHOLD` | Anomaly threshold (sigma) | `3.0` |

### 5.2 Config File (TOML)

```toml
[server]
netflow_port = 2055
sflow_port = 6343
ipfix_port = 4739
metrics_port = 9090

[collectors]
netflow_v5 = true
netflow_v9 = true
sflow_v5 = true
ipfix = true

[anomaly]
enabled = true
alpha = 0.3
threshold_sigma = 3.0

[database]
url = "postgres://user:pass@localhost/flows"
pool_size = 10

[queue]
url = "amqp://localhost:5672"
exchange = "flow_events"
```

---

## 6. Why Rust?

### 6.1 Advantages

| Aspect | Benefit |
|--------|---------|
| **Memory Safety** | No GC, no null pointers, no data races |
| **Performance** | Zero-cost abstractions, inline assembly |
| **Concurrency** | Fearless concurrency, async/await |
| **Reliability** | Compile-time correctness guarantees |
| **Binary Size** | Small, static binaries |

### 6.2 Performance Characteristics

| Operation | Latency | Throughput |
|-----------|---------|------------|
| **NetFlow v5 parse** | < 1µs | 1M packets/sec |
| **sFlow parse** | < 2µs | 500K packets/sec |
| **EWMA update** | < 100ns | 10M ops/sec |
| **DB batch insert** | < 10ms | 100K rows/sec |

### 6.3 Memory Safety Example

```rust
// Rust prevents buffer overflows at compile time
fn parse_netflow_header(data: &[u8]) -> Result<NetFlowV5Header, ParseError> {
    if data.len() < std::mem::size_of::<NetFlowV5Header>() {
        return Err(ParseError::InsufficientData);
    }
    
    // Safe slice indexing
    let header = NetFlowV5Header {
        version: u16::from_be_bytes([data[0], data[1]]),
        count: u16::from_be_bytes([data[2], data[3]]),
        // ... more fields
    };
    
    Ok(header)
}
```

---

## 7. API Endpoints

### 7.1 Health & Metrics

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/health` | GET | Health check |
| `/metrics` | GET | Prometheus metrics |
| `/ready` | GET | Readiness probe |

### 7.2 Status API

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/v1/stats` | GET | Collector statistics |
| `/api/v1/templates` | GET | Active NetFlow templates |

---

## 8. Development Guide

### 8.1 Build

```bash
cd rust_engine
cargo build --release
```

### 8.2 Test

```bash
cargo test --all-features
```

### 8.3 Lint

```bash
cargo clippy -- -D warnings
cargo fmt --check
```

### 8.4 Run

```bash
RUST_LOG=info cargo run --release
```

### 8.5 Benchmark

```bash
cargo bench
```

---

## 9. Docker

### 9.1 Dockerfile

```dockerfile
# Build stage
FROM rust:1.92-alpine AS builder
WORKDIR /app
RUN apk add --no-cache musl-dev
COPY Cargo.toml Cargo.lock ./
COPY src ./src
RUN cargo build --release

# Runtime stage
FROM alpine:3.19
COPY --from=builder /app/target/release/rust_engine /rust_engine
EXPOSE 2055/udp 6343/udp 4739/udp 9090
ENTRYPOINT ["/rust_engine"]
```

### 9.2 Docker Compose

```yaml
rust-engine:
  build: ./rust_engine
  ports:
    - "2055:2055/udp"    # NetFlow
    - "6343:6343/udp"    # sFlow
    - "4739:4739/udp"    # IPFIX
    - "9090:9090"        # Metrics
  environment:
    - DATABASE_URL=postgres://timescaledb:5432/flows
    - RABBITMQ_URL=amqp://rabbitmq:5672
  depends_on:
    - timescaledb
    - rabbitmq
```

---

## 10. Monitoring

### 10.1 Grafana Dashboard

Rust Engine metrics dapat divisualisasikan dengan Grafana:

```
┌────────────────────────────────────────────────────────────┐
│                  Flow Processing Dashboard                  │
├────────────────────────────────────────────────────────────┤
│  ┌─────────────────┐  ┌─────────────────┐                  │
│  │  Packets/sec    │  │  Bytes/sec      │                  │
│  │  ████████████   │  │  ██████████████ │                  │
│  │  12.5K          │  │  1.2 GB         │                  │
│  └─────────────────┘  └─────────────────┘                  │
│                                                             │
│  ┌─────────────────┐  ┌─────────────────┐                  │
│  │  Anomalies/hour │  │  Processing     │                  │
│  │                 │  │  Latency (p99)  │                  │
│  │  ▃▅▂▇▃▂▅▃      │  │  0.8ms          │                  │
│  │  23             │  │                 │                  │
│  └─────────────────┘  └─────────────────┘                  │
│                                                             │
│  Flow Sources:                                             │
│  ├── Router-Core-01: 5,234 flows/min                      │
│  ├── Switch-Dist-01: 2,891 flows/min                      │
│  └── Firewall-Edge:  1,456 flows/min                      │
└────────────────────────────────────────────────────────────┘
```

---

## 11. Integration with Backend

### 11.1 RabbitMQ Events

| Event | Queue | Payload |
|-------|-------|---------|
| `anomaly.detected` | `rust.anomalies` | Anomaly details |
| `flow.batch` | `rust.flows` | Aggregated flows |
| `threshold.exceeded` | `rust.alerts` | Threshold alerts |

### 11.2 Database Schema (TimescaleDB)

```sql
CREATE TABLE flows (
    time TIMESTAMPTZ NOT NULL,
    source_ip INET,
    dest_ip INET,
    source_port INTEGER,
    dest_port INTEGER,
    protocol INTEGER,
    bytes BIGINT,
    packets BIGINT,
    exporter_ip INET
);

SELECT create_hypertable('flows', 'time');
```

---

**Document Version**: 2.2.0  
**Last Updated**: 17 Januari 2026
