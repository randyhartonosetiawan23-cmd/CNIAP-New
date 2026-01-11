# Referensi Toolchain Rust Berkinerja Tinggi

> **Versi Dokumen**: 4.0.0 (Version Accurate) | **Pembaruan Terakhir**: Januari 2026
> **Rust Edition**: `2024` | **Tokio**: `1.48` | **Actix-web**: `4.12.1`
> **Fokus**: Zero-Copy Parsing, High Concurrency, Memory Safety

Dokumen ini adalah standar teknis definitif untuk pengembangan Rust Engine di CNIAP versi 2.2.0.

---

## 1. Spesifikasi Versi Teknologi (Q1 2026)

| Komponen | Versi Aktual | Fungsi |
| :--- | :--- | :--- |
| **Rust Edition** | `2024` | Compiler & language features terbaru |
| **Tokio** | `1.48` | Async runtime |
| **Actix-web** | `4.12.1` | Web framework (optional endpoints) |
| **SQLx** | `0.8.6` | Async PostgreSQL driver |
| **Lapin** | `2.5` | RabbitMQ client |
| **Redis** | `0.27` | Redis client |
| **Serde** | `1.0` | Serialization framework |
| **Tracing** | `0.1` | Structured logging |
| **netflow_parser** | `0.7.3` | NetFlow/IPFIX parsing |

---

## 2. Arsitektur Rust Engine

Rust Engine menangani:
1.  **NetFlow/IPFIX Collector**: Menerima data trafik dari router (UDP port 2055).
2.  **Anomaly Detection**: Analisis pola trafik secara real-time.
3.  **Cache Layer**: High-performance caching untuk data telemetri.

### 2.1 Struktur Proyek
```
rust_engine/
├── src/
│   ├── main.rs           # Entry point
│   ├── lib.rs            # Library exports
│   ├── config.rs         # Configuration (dotenvy)
│   ├── netflow/          # NetFlow parsing
│   │   ├── mod.rs
│   │   ├── v5.rs         # NetFlow v5
│   │   └── v9_ipfix.rs   # NetFlow v9 / IPFIX
│   ├── anomaly/          # Anomaly detection
│   ├── policy/           # Policy matching
│   ├── cache/            # Redis/in-memory cache
│   └── messaging/        # RabbitMQ consumer/producer
├── Cargo.toml
└── Cargo.lock
```

---

## 3. Zero-Copy Parsing

Untuk memproses jutaan paket per detik, hindari penyalinan data.

### 3.1 Menggunakan `bytes` Crate
```rust
use bytes::{Bytes, Buf};

pub fn parse_netflow_header(data: &mut Bytes) -> Result<NetFlowHeader, ParseError> {
    if data.remaining() < 24 {
        return Err(ParseError::InsufficientData);
    }
    
    Ok(NetFlowHeader {
        version: data.get_u16(),
        count: data.get_u16(),
        sys_uptime: data.get_u32(),
        unix_secs: data.get_u32(),
        unix_nsecs: data.get_u32(),
        flow_sequence: data.get_u32(),
        engine_type: data.get_u8(),
        engine_id: data.get_u8(),
        sampling_interval: data.get_u16(),
    })
}
```

---

## 4. Pola Konkurensi

### 4.1 Tokio Multi-Threaded Runtime
```rust
#[tokio::main]
async fn main() -> Result<()> {
    tracing_subscriber::fmt()
        .with_env_filter("info,cniap_engine=debug")
        .json()
        .init();

    // Spawn multiple listeners
    tokio::select! {
        _ = netflow_listener(2055) => {},
        _ = syslog_listener(514) => {},
        _ = rabbitmq_consumer() => {},
    }
    
    Ok(())
}
```

### 4.2 Shared State dengan `Arc<RwLock<T>>`
```rust
use std::sync::Arc;
use tokio::sync::RwLock;
use dashmap::DashMap;

// DashMap untuk concurrent HashMap (lebih cepat dari RwLock<HashMap>)
type MetricsStore = Arc<DashMap<String, u64>>;

async fn update_metric(store: MetricsStore, key: String, value: u64) {
    store.insert(key, value);
}
```

---

## 5. Error Handling

### 5.1 `thiserror` untuk Custom Errors
```rust
use thiserror::Error;

#[derive(Error, Debug)]
pub enum EngineError {
    #[error("NetFlow parse error: {0}")]
    ParseError(String),
    
    #[error("Database error: {0}")]
    DatabaseError(#[from] sqlx::Error),
    
    #[error("RabbitMQ error: {0}")]
    MessagingError(#[from] lapin::Error),
}
```

### 5.2 `anyhow` untuk Application Level
```rust
use anyhow::{Context, Result};

async fn process_packet(data: Bytes) -> Result<()> {
    let header = parse_header(&data)
        .context("Failed to parse NetFlow header")?;
    
    // ...
    Ok(())
}
```

---

## 6. Build Optimization (Release Profile)

```toml
[profile.release]
opt-level = 3      # Maximum optimization
lto = true         # Link Time Optimization (Full)
codegen-units = 1  # Single codegen unit for better optimization
strip = true       # Strip symbols from binary
panic = "abort"    # No unwinding - smaller binary
```

**Hasil**: Binary size berkurang ~30%, performa meningkat ~10-15%.

---

## 7. Testing

### 7.1 Unit Tests
```rust
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_netflow_v5_header_parsing() {
        let raw = bytes::Bytes::from_static(&[0, 5, 0, 10, /* ... */]);
        let header = parse_netflow_header(&mut raw.clone()).unwrap();
        assert_eq!(header.version, 5);
        assert_eq!(header.count, 10);
    }
}
```

### 7.2 Async Tests
```rust
#[tokio::test]
async fn test_rabbitmq_publish() {
    let result = publish_message("test.queue", b"hello").await;
    assert!(result.is_ok());
}
```

---

## 8. Referensi Eksternal

*   [Tokio Documentation](https://tokio.rs/)
*   [Actix-web Guide](https://actix.rs/docs)
*   [Rust Async Book](https://rust-lang.github.io/async-book/)
