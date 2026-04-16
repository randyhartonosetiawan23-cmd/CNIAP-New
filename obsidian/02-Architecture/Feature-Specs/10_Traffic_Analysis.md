# Fitur: Traffic Analysis (Analisis Trafik)

> **Version**: 2.2.0  
> **Last Updated**: 17 Januari 2026  
> **Status**: ✅ Production Ready  
> **Modul Backend**: `app/domains/traffic/`  
> **Engine**: Rust Engine (`rust_engine/`) untuk high-throughput processing

---

## 1. Overview

### 1.1 Tujuan Bisnis
Traffic Analysis menyediakan visibilitas mendalam terhadap penggunaan bandwidth dan pola trafik jaringan:
- **NetFlow/sFlow Collection**: Mengumpulkan flow data dari network devices
- **Bandwidth Monitoring**: Real-time dan historical bandwidth usage
- **Top Talkers**: Identifikasi sumber trafik terbesar
- **Application Recognition**: Klasifikasi trafik berdasarkan aplikasi
- **Anomaly Detection**: Deteksi pola trafik mencurigakan

### 1.2 Kapabilitas Utama
- ✅ NetFlow v5/v9, IPFIX, sFlow support
- ✅ Real-time bandwidth graphs
- ✅ Top N analysis (IPs, protocols, applications)
- ✅ Historical data retention (configurable)
- ✅ Traffic classification (DPI-lite)
- ✅ Threshold-based alerting
- ✅ Geolocation mapping
- ✅ High-performance Rust processing engine

---

## 2. Arsitektur

### 2.1 Diagram Komponen
```
┌────────────────────────────────────────────────────────────────┐
│                   TRAFFIC ANALYSIS DOMAIN                       │
├────────────────────────────────────────────────────────────────┤
│                                                                 │
│   Network Devices                    RUST ENGINE                │
│  ┌─────────┐ ┌─────────┐     ┌─────────────────────────────┐   │
│  │Router-1 │ │Switch-1 │     │    Flow Collector           │   │
│  │(NetFlow)│ │(sFlow)  │────>│    ┌─────────────────────┐  │   │
│  └─────────┘ └─────────┘     │    │ UDP Listeners       │  │   │
│       │           │          │    │ - Port 2055 (NetFlow)│  │   │
│       │   Flow    │          │    │ - Port 6343 (sFlow)  │  │   │
│       │  Export   │          │    └──────────┬──────────┘  │   │
│       │           │          │               │             │   │
│       ▼           ▼          │    ┌──────────▼──────────┐  │   │
│  ┌─────────────────────┐     │    │   Flow Parser       │  │   │
│  │ Flow Packets (UDP)  │────>│    │   (Zero-copy)       │  │   │
│  └─────────────────────┘     │    └──────────┬──────────┘  │   │
│                              │               │             │   │
│                              │    ┌──────────▼──────────┐  │   │
│                              │    │   Aggregator        │  │   │
│                              │    │   (Time windows)    │  │   │
│                              │    └──────────┬──────────┘  │   │
│                              └───────────────┼─────────────┘   │
│                                              │                 │
│                                              ▼                 │
│  ┌───────────────────────────────────────────────────────────┐ │
│  │                    TimescaleDB                             │ │
│  │   ┌─────────────┐  ┌─────────────┐  ┌─────────────────┐   │ │
│  │   │ flow_data   │  │ bandwidth   │  │ top_talkers     │   │ │
│  │   │ (hypertable)│  │ (hypertable)│  │ (materialized)  │   │ │
│  │   └─────────────┘  └─────────────┘  └─────────────────┘   │ │
│  └───────────────────────────────────────────────────────────┘ │
│                              │                                 │
│                              ▼                                 │
│  ┌───────────────────────────────────────────────────────────┐ │
│  │                    Python Backend                          │ │
│  │   ┌─────────────────────────────────────────────────────┐ │ │
│  │   │              Traffic Service Layer                   │ │ │
│  │   │  ┌─────────────┐  ┌────────────┐  ┌──────────────┐  │ │ │
│  │   │  │ FlowService │  │ BWService  │  │ AlertService │  │ │ │
│  │   │  └─────────────┘  └────────────┘  └──────────────┘  │ │ │
│  │   └─────────────────────────────────────────────────────┘ │ │
│  └───────────────────────────────────────────────────────────┘ │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 2.2 Data Flow Pipeline
```
┌──────────┐    ┌──────────┐    ┌──────────┐    ┌──────────┐
│ Network  │    │   Rust   │    │ Timescale│    │  Python  │
│ Device   │    │  Engine  │    │    DB    │    │ Backend  │
└────┬─────┘    └────┬─────┘    └────┬─────┘    └────┬─────┘
     │               │               │               │
     │ Flow Packets  │               │               │
     │ (UDP)         │               │               │
     │──────────────>│               │               │
     │               │               │               │
     │               │ Parse & Aggregate             │
     │               │ (batch insert) │               │
     │               │──────────────>│               │
     │               │               │               │
     │               │               │ Query via API │
     │               │               │<──────────────│
     │               │               │               │
     │               │               │ Return Data   │
     │               │               │──────────────>│
```

---

## 3. Model Data

### 3.1 TimescaleDB Hypertables
```sql
-- Flow data (main hypertable)
CREATE TABLE flow_data (
    time            TIMESTAMPTZ NOT NULL,
    exporter_ip     INET NOT NULL,
    src_ip          INET NOT NULL,
    dst_ip          INET NOT NULL,
    src_port        INTEGER,
    dst_port        INTEGER,
    protocol        SMALLINT,
    bytes           BIGINT NOT NULL,
    packets         BIGINT NOT NULL,
    tcp_flags       SMALLINT,
    tos             SMALLINT,
    input_ifindex   INTEGER,
    output_ifindex  INTEGER,
    src_as          INTEGER,
    dst_as          INTEGER
);

SELECT create_hypertable('flow_data', 'time', chunk_time_interval => INTERVAL '1 hour');

-- Create compression policy (compress after 1 day)
ALTER TABLE flow_data SET (
    timescaledb.compress,
    timescaledb.compress_segmentby = 'exporter_ip'
);
SELECT add_compression_policy('flow_data', INTERVAL '1 day');

-- Retention policy (keep 90 days)
SELECT add_retention_policy('flow_data', INTERVAL '90 days');
```

### 3.2 Aggregated Views
```sql
-- Bandwidth per interface (5-minute aggregation)
CREATE MATERIALIZED VIEW bandwidth_5min
WITH (timescaledb.continuous) AS
SELECT 
    time_bucket('5 minutes', time) AS bucket,
    exporter_ip,
    input_ifindex,
    SUM(bytes) AS bytes_in,
    SUM(packets) AS packets_in
FROM flow_data
GROUP BY bucket, exporter_ip, input_ifindex
WITH NO DATA;

SELECT add_continuous_aggregate_policy('bandwidth_5min',
    start_offset => INTERVAL '1 hour',
    end_offset => INTERVAL '5 minutes',
    schedule_interval => INTERVAL '5 minutes'
);

-- Top talkers (hourly)
CREATE MATERIALIZED VIEW top_talkers_hourly
WITH (timescaledb.continuous) AS
SELECT 
    time_bucket('1 hour', time) AS bucket,
    src_ip,
    dst_ip,
    SUM(bytes) AS total_bytes,
    SUM(packets) AS total_packets,
    COUNT(*) AS flow_count
FROM flow_data
GROUP BY bucket, src_ip, dst_ip
WITH NO DATA;
```

### 3.3 Entity Tables (PostgreSQL)
```mermaid
erDiagram
    FlowExporter ||--o{ Interface : "has"
    FlowExporter ||--o{ FlowData : "exports"
    Interface ||--o{ BandwidthAlert : "triggers"
    Application ||--o{ FlowData : "classified_as"
    
    FlowExporter {
        uuid id PK
        inet ip_address UK
        string name
        enum type
        string snmp_community
        boolean is_active
    }
    
    Interface {
        uuid id PK
        uuid exporter_id FK
        int ifindex
        string name
        bigint speed
        string description
        bigint warning_threshold
        bigint critical_threshold
    }
    
    Application {
        uuid id PK
        string name
        int_array ports
        string protocol_pattern
        string category
    }
    
    BandwidthAlert {
        uuid id PK
        uuid interface_id FK
        enum severity
        bigint current_value
        bigint threshold
        datetime triggered_at
        datetime resolved_at
    }
```

---

## 4. API Endpoints

### 4.1 Flow Query API
```
GET /api/v1/traffic/flows                       # Query flows (with filters)
GET /api/v1/traffic/flows/top-sources           # Top source IPs
GET /api/v1/traffic/flows/top-destinations      # Top destination IPs
GET /api/v1/traffic/flows/top-conversations     # Top src-dst pairs
GET /api/v1/traffic/flows/by-protocol           # Traffic by protocol
GET /api/v1/traffic/flows/by-application        # Traffic by application
GET /api/v1/traffic/flows/by-country            # Traffic by country (GeoIP)
```

### 4.2 Bandwidth API
```
GET /api/v1/traffic/bandwidth                   # Overall bandwidth
GET /api/v1/traffic/bandwidth/interfaces        # Per-interface bandwidth
GET /api/v1/traffic/bandwidth/interfaces/{id}   # Specific interface
GET /api/v1/traffic/bandwidth/devices/{id}      # Per-device bandwidth
GET /api/v1/traffic/bandwidth/history           # Historical data
```

### 4.3 Alert API
```
GET  /api/v1/traffic/alerts                     # List active alerts
POST /api/v1/traffic/alerts/acknowledge/{id}    # Acknowledge alert
GET  /api/v1/traffic/alerts/history             # Alert history
```

### 4.4 Exporter Management
```
GET    /api/v1/traffic/exporters                # List exporters
POST   /api/v1/traffic/exporters                # Register exporter
GET    /api/v1/traffic/exporters/{id}           # Get exporter detail
PUT    /api/v1/traffic/exporters/{id}           # Update exporter
DELETE /api/v1/traffic/exporters/{id}           # Remove exporter
GET    /api/v1/traffic/exporters/{id}/interfaces # List interfaces
```

### 4.5 Contoh Request/Response

#### Get Top Talkers
```http
GET /api/v1/traffic/flows/top-sources?period=1h&limit=10
```

**Response:**
```json
{
  "period": {
    "start": "2026-01-08T09:00:00Z",
    "end": "2026-01-08T10:00:00Z"
  },
  "data": [
    {
      "rank": 1,
      "ip": "10.0.1.50",
      "hostname": "fileserver-01",
      "bytes": 15728640000,
      "bytes_human": "14.65 GB",
      "packets": 12500000,
      "percentage": 23.5,
      "top_destinations": [
        {"ip": "10.0.2.0/24", "bytes": 10000000000}
      ]
    },
    {
      "rank": 2,
      "ip": "10.0.1.25",
      "hostname": "proxy-server",
      "bytes": 8589934592,
      "bytes_human": "8.00 GB",
      "packets": 7200000,
      "percentage": 12.8
    }
  ],
  "total_bytes": 66909847552
}
```

#### Get Interface Bandwidth
```http
GET /api/v1/traffic/bandwidth/interfaces/550e8400?period=24h&resolution=5m
```

**Response:**
```json
{
  "interface": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "name": "GigabitEthernet0/1",
    "exporter": "core-router-01",
    "speed_bps": 1000000000
  },
  "period": {
    "start": "2026-01-07T10:00:00Z",
    "end": "2026-01-08T10:00:00Z"
  },
  "resolution": "5 minutes",
  "data": [
    {
      "time": "2026-01-08T10:00:00Z",
      "in_bps": 450000000,
      "out_bps": 380000000,
      "in_utilization": 45.0,
      "out_utilization": 38.0
    }
  ],
  "summary": {
    "avg_in_bps": 420000000,
    "avg_out_bps": 350000000,
    "max_in_bps": 890000000,
    "max_out_bps": 720000000,
    "95th_in_bps": 780000000,
    "95th_out_bps": 650000000
  }
}
```

---

## 5. Rust Engine Implementation

### 5.1 Flow Collector
```rust
// rust_engine/src/collectors/netflow.rs

use tokio::net::UdpSocket;
use std::sync::Arc;

pub struct NetFlowCollector {
    socket: Arc<UdpSocket>,
    parser: NetFlowParser,
    aggregator: FlowAggregator,
    db_writer: BatchWriter,
}

impl NetFlowCollector {
    pub async fn run(&self) -> Result<(), CollectorError> {
        let mut buf = vec![0u8; 65535];
        
        loop {
            let (len, src) = self.socket.recv_from(&mut buf).await?;
            
            // Parse NetFlow packet (zero-copy)
            let flows = self.parser.parse(&buf[..len], src)?;
            
            // Add to aggregator
            for flow in flows {
                self.aggregator.add(flow).await;
            }
            
            // Flush if buffer is full
            if self.aggregator.should_flush() {
                let batch = self.aggregator.flush();
                self.db_writer.write_batch(batch).await?;
            }
        }
    }
}
```

### 5.2 Performance Optimizations
```rust
// rust_engine/src/aggregator.rs

use dashmap::DashMap;
use std::time::Duration;

pub struct FlowAggregator {
    // Lock-free concurrent hashmap
    flows: DashMap<FlowKey, FlowAggregate>,
    window_duration: Duration,
    max_flows: usize,
}

impl FlowAggregator {
    pub async fn add(&self, flow: ParsedFlow) {
        let key = FlowKey::from(&flow);
        
        self.flows
            .entry(key)
            .and_modify(|agg| {
                agg.bytes += flow.bytes;
                agg.packets += flow.packets;
                agg.flow_count += 1;
            })
            .or_insert_with(|| FlowAggregate::from(flow));
    }
    
    pub fn flush(&self) -> Vec<FlowRecord> {
        let records: Vec<_> = self.flows
            .iter()
            .map(|entry| FlowRecord::from(entry.value()))
            .collect();
        
        self.flows.clear();
        records
    }
}
```

### 5.3 Performance Metrics
| Metric | Value |
| :--- | :--- |
| Flows per second | > 500,000 |
| Memory per million flows | ~200 MB |
| Batch insert latency | < 50ms |
| CPU usage (per core) | < 30% |

---

## 6. Traffic Classification

### 6.1 Application Recognition
```yaml
# config/applications.yaml
applications:
  - name: "HTTP/HTTPS"
    ports: [80, 443, 8080, 8443]
    protocols: [tcp]
    category: "web"
    
  - name: "DNS"
    ports: [53]
    protocols: [tcp, udp]
    category: "infrastructure"
    
  - name: "SSH"
    ports: [22]
    protocols: [tcp]
    category: "management"
    
  - name: "Microsoft 365"
    domain_patterns:
      - "*.office365.com"
      - "*.microsoft.com"
    category: "cloud_apps"
    
  - name: "YouTube"
    domain_patterns:
      - "*.youtube.com"
      - "*.googlevideo.com"
    category: "streaming"
```

### 6.2 Protocol Distribution
| Protocol | Typical % | Category |
| :--- | :--- | :--- |
| HTTPS (443) | 60-70% | Web |
| HTTP (80) | 5-10% | Web |
| QUIC (443/UDP) | 10-15% | Web |
| DNS (53) | 2-5% | Infrastructure |
| Other | 10-20% | Various |

---

## 7. GeoIP Integration

### 7.1 Country Mapping
```python
# backend/app/domains/traffic/services/geoip_service.py

import geoip2.database

class GeoIPService:
    def __init__(self, db_path: str):
        self.reader = geoip2.database.Reader(db_path)
    
    def lookup(self, ip: str) -> dict:
        try:
            response = self.reader.city(ip)
            return {
                "country_code": response.country.iso_code,
                "country_name": response.country.name,
                "city": response.city.name,
                "latitude": response.location.latitude,
                "longitude": response.location.longitude,
            }
        except geoip2.errors.AddressNotFoundError:
            return {"country_code": "XX", "country_name": "Unknown"}
```

### 7.2 Geographic Visualization
- World map dengan traffic heatmap
- Country-level aggregation
- Top countries by traffic volume
- Unusual country detection (alerting)

---

## 8. Alerting & Thresholds

### 8.1 Alert Types
| Alert | Condition | Severity |
| :--- | :--- | :--- |
| High bandwidth | > 80% utilization | Warning |
| Critical bandwidth | > 95% utilization | Critical |
| Interface down | No flows for 5 min | Critical |
| DDoS suspected | Unusual spike pattern | Critical |
| New top talker | Unknown IP in top 10 | Info |

### 8.2 Alert Configuration
```json
{
  "alert_rules": [
    {
      "name": "high_bandwidth",
      "condition": "utilization > 80",
      "duration": "5m",
      "severity": "warning",
      "notification": ["email", "slack"]
    },
    {
      "name": "ddos_detection",
      "condition": "packets_per_second > 1000000 AND unique_sources < 10",
      "duration": "1m",
      "severity": "critical",
      "notification": ["email", "sms", "pagerduty"]
    }
  ]
}
```

---

## 9. Data Retention

### 9.1 Retention Policies
| Data Type | Raw | 5-min Agg | 1-hour Agg | Daily Agg |
| :--- | :--- | :--- | :--- | :--- |
| Flow data | 7 days | 30 days | 90 days | 1 year |
| Bandwidth | 7 days | 30 days | 90 days | 2 years |
| Top talkers | - | - | 30 days | 1 year |
| Alerts | - | - | - | 2 years |

### 9.2 Storage Estimates
```
Daily flow volume: ~500 million flows
Raw storage: ~100 GB/day (compressed)
After aggregation: ~5 GB/day
Monthly total: ~150 GB
```

---

## 10. Dashboard Widgets

### 10.1 Available Widgets
| Widget | Data Source | Refresh |
| :--- | :--- | :--- |
| Real-time Bandwidth | Live | 5 sec |
| Top 10 Talkers | 5-min agg | 1 min |
| Protocol Distribution | 5-min agg | 1 min |
| Geographic Map | 1-hour agg | 5 min |
| Interface Status | Live | 30 sec |
| Alert Summary | Alerts | 30 sec |

### 10.2 Visualization Types
- Time-series graphs (bandwidth, packets)
- Stacked area charts (protocol breakdown)
- Sankey diagrams (traffic flow)
- Heatmaps (hourly patterns)
- World maps (geographic distribution)

---

## 11. Integration Points

### 11.1 Related Features
- **Observability**: Metrics exported to Prometheus
- **Alerting**: Integration with alert manager
- **IPAM**: IP-to-hostname resolution
- **AI Engine**: Anomaly detection input

### 11.2 External Integrations
- Grafana dashboards
- Prometheus metrics
- Elasticsearch (optional long-term storage)
- SIEM systems (syslog export)

---

## 12. Security Considerations

### 12.1 Data Privacy
- ✅ IP anonymization option for privacy compliance
- ✅ Configurable PII data retention
- ✅ Access control per data category
- ✅ Audit logging for queries

### 12.2 Performance Security
- ✅ Rate limiting on API endpoints
- ✅ Query timeout limits
- ✅ Resource quotas per user

---

## 13. Referensi Terkait

- [[07_Network_Topology]] - Device topology
- [[08_IPAM]] - IP address mapping
- [[13_Observability]] - Metrics & logging
- [[12_AI_Anomaly_Detection]] - Traffic anomaly detection
