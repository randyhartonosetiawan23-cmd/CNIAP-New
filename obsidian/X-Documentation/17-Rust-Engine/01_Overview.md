# Rust Engine Overview

**Rust Engine** adalah komponen analitik berkinerja tinggi. Ditulis dalam **Rust**, layanan ini menjamin keamanan memori (*memory safety*) tanpa Garbage Collector, ideal untuk pemrosesan data bervolume tinggi.

---

## 1. Fitur Utama

### A. NetFlow v5/v9 Collector

Menerima aliran data trafik jaringan dari router core.

- **Zero-Copy Parsing**: Membedah paket binary NetFlow dengan efisiensi ekstrem
- **Header Validation**: Verify version, count, sequence number
- **Record Parsing**: Extract source/dest IP, ports, bytes, packets

### B. sFlow v5 Collector

Menerima samples dari network switches.

- **Flow Samples**: Parse sampled packets
- **Counter Samples**: Interface counters
- **IPv4/IPv6 Support**: Handle both agent address types

### C. IPFIX Collector (NetFlow v10)

RFC 7011 compliant IPFIX processing.

- **Template Management**: Dynamic template caching per exporter
- **Enterprise Fields**: Vendor-specific information elements
- **Data Record Parsing**: Variable-length field support

### D. Prometheus Metrics Export *(NEW)*

Expose metrics untuk Prometheus scraping.

- **Counter Metrics**: packets_received, bytes_received, flows_processed
- **Per-Collector Metrics**: sflow_packets, ipfix_packets
- **Cache Metrics**: hits, misses
- **Export Format**: Standard Prometheus exposition format

### E. Deteksi Anomali (AI/ML)

Model statistik ringan untuk mendeteksi perilaku mencurigakan:

- **DDoS Detection**: Lonjakan mendadak paket SYN/UDP
- **Volume Anomaly**: EWMA-based threshold detection
- **Seasonal Patterns**: Hour-of-day traffic patterns
- **Security Alerts**: Publish events ke RabbitMQ

### F. Policy Consumer

Process policy updates dari RabbitMQ.

- **Real-time Updates**: Policy enforcement tanpa restart
- **JSON Deserialization**: Parse policy rules

---

## 2. Arsitektur

```mermaid
flowchart TB
    subgraph Ingestion
        NetFlow[NetFlow v5/v9<br/>UDP 2055]
        sFlow[sFlow v5<br/>UDP 6343]
        IPFIX[IPFIX/v10<br/>UDP 4739]
    end

    subgraph RustEngine
        Collectors[UDP Listeners]
        Parser[Packet Parser]
        Aggregator[Flow Aggregator]
        Anomaly[Anomaly Detector]
        Metrics[Prometheus Metrics]
        Cache[Template Cache]
    end

    subgraph Storage
        TimescaleDB[(TimescaleDB)]
        RabbitMQ{{RabbitMQ}}
    end

    NetFlow --> Collectors
    sFlow --> Collectors
    IPFIX --> Collectors
    Collectors --> Parser
    Parser --> Cache
    Parser --> Aggregator
    Aggregator --> Anomaly
    Aggregator --> TimescaleDB
    Anomaly --> |"Alert Events"| RabbitMQ
    Metrics --> |"/metrics"| Prometheus[Prometheus]
```

---

## 3. Test Coverage

| Module | Tests | Deskripsi |
|--------|-------|-----------|
| `netflow::v5` | 11 | Header, record, packet parsing |
| `netflow::v9` | 10 | Template, data flow parsing |
| `sflow` | 11 | Sample format, header parsing |
| `metrics` | 9 | Counters, Prometheus export |
| `anomaly` | 4 | EWMA, seasonal, volume detection |
| `security` | 6 | API key, source validation |
| `aggregator` | 1 | Flow aggregation |
| `config` | 2 | Exporter configuration |
| `services::policy` | 1 | Policy deserialization |
| **Total** | **54+** | ✅ ALL PASS |

---

## 4. Keamanan & Stabilitas

Keunggulan utama Rust:

- **No Segfaults**: Borrow checker mencegah null pointer dereference
- **No Data Races**: Thread safety dijamin saat kompilasi
- **Predictable Performance**: Tanpa GC, latensi konsisten
- **Zero-Copy Parsing**: Minimal memory allocation

---

## 5. Prometheus Metrics

```
# HELP cniap_packets_received_total Total packets received
# TYPE cniap_packets_received_total counter
cniap_packets_received_total 12345

# HELP cniap_bytes_received_total Total bytes received
# TYPE cniap_bytes_received_total counter
cniap_bytes_received_total 1500000

# HELP cniap_flows_processed_total Total flows processed
# TYPE cniap_flows_processed_total counter
cniap_flows_processed_total 5000

# HELP cniap_sflow_packets_total sFlow packets received
# TYPE cniap_sflow_packets_total counter
cniap_sflow_packets_total 3000

# HELP cniap_ipfix_packets_total IPFIX packets received
# TYPE cniap_ipfix_packets_total counter
cniap_ipfix_packets_total 2000
```

---

## 6. Integrasi TimescaleDB

Rust Engine menulis data Time-Series ke TimescaleDB menggunakan teknik Bulk Insert untuk meminimalkan overhead IO.
