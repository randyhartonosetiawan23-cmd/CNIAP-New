# Go Engine Overview

**Go Engine** adalah layanan mikro berkinerja tinggi yang ditulis dalam **Go (Golang)**, dirancang untuk tugas-tugas yang membutuhkan konkurensi tinggi dan latensi rendah.

---

## 1. Tanggung Jawab Utama

### A. SNMP Poller Masif

Mengumpulkan data telemetri (CPU, RAM, Traffic) dari ratusan perangkat jaringan secara paralel.

- **Goroutines**: Setiap perangkat ditangani oleh *goroutine* ringan
- **Efisiensi**: Polling 500+ perangkat dalam < 10 detik
- **GetBulk Support**: Efficient mass data collection

### B. RADIUS CoA (Change of Authorization)

Menangani permintaan pemutusan koneksi atau perubahan bandwidth pengguna secara instan.

- **Disconnect Session**: Memutus user dari jaringan
- **Mass Disconnect**: Bulk disconnect banyak user sekaligus
- **Generic CoA**: Kirim perintah CoA custom (re-auth, update bandwidth)

### C. SNMP Trap Receiver *(NEW)*

Menerima SNMP trap dari network devices untuk event monitoring.

- **Source Validation**: Hanya terima trap dari IP yang diizinkan
- **Rate Limiting**: Token bucket untuk mencegah flood
- **Trap Types**: coldStart, warmStart, linkDown, linkUp, authenticationFailure

### D. Zabbix Integration

Sinkronisasi hosts dan alert polling dengan Zabbix server.

- **Host Sync**: Sinkronisasi hosts antara NMS dan Zabbix
- **Alert Polling**: Background polling untuk alerts
- **Host Groups**: Create/manage host groups

### E. Device Discovery

Scheduled network scanning untuk menemukan device baru.

- **SNMP Probe**: Query sysDescr, sysName, sysObjectID, sysUptime
- **Fingerprinting**: Identify device type dan capabilities

### F. Zero Touch Provisioning (ZTP)

Auto-provisioning config saat device boot.

- **DHCP Layer**: Provisioning config saat device boot
- **Redis Cache**: Track provisioned devices

### G. eBPF Acceleration (XDP Firewall)

Akselerasi tingkat kernel untuk memfilter paket berbahaya (DDoS Protection).

- **XDP Program**: Ditulis dalam C, berjalan di level driver NIC
- **Low Latency**: Filter paket < 1ms sebelum menyentuh aplikasi
- **Direct Block**: Memblokir IP blacklist secara dinamis via BPF Maps

---

## 2. Arsitektur Komunikasi

```mermaid
flowchart LR
    subgraph Backend
        FastAPI[FastAPI Backend]
        TaskIQ[TaskIQ Worker]
    end

    subgraph MessageBroker
        RabbitMQ{{RabbitMQ}}
    end

    subgraph GoEngine
        Consumer[Queue Consumer]
        CoA[CoA Handler]
        SNMP[SNMP Handler]
        Zabbix[Zabbix Handler]
        Trap[Trap Receiver]
        Discovery[Discovery Service]
        XDP[XDP Firewall]
    end

    subgraph Network
        Devices[Network Devices]
    end

    FastAPI --> |"Publish Job"| RabbitMQ
    RabbitMQ --> |"go.coa.requests"| Consumer
    RabbitMQ --> |"go.xdp.block_ip"| Consumer
    Consumer --> CoA
    Consumer --> SNMP
    Consumer --> XDP
    Devices --> |"UDP 162"| Trap
    Devices --> |"XDP Hook"| XDP
    XDP --> |"Pass/Drop"| Devices
    SNMP --> |"SNMP 161"| Devices
    CoA --> |"CoA 3799"| Devices
```

---

## 3. Queue Configuration

| Queue | Handler | Deskripsi |
|-------|---------|-----------|
| `go.coa.requests` | HandleDisconnect | Single user disconnect |
| `go.coa.mass` | HandleMassDisconnect | Bulk disconnect |
| `go.coa.generic` | HandleCoAGeneric | Custom CoA attributes |
| `go.snmp.requests` | SNMP Handler | Device polling |
| `go.zabbix.sync` | Zabbix Handler | Host synchronization |

---

## 4. Test Coverage

| Module | Tests | Status |
|--------|-------|--------|
| `internal/snmp` | 13 | ✅ PASS |
| `internal/zabbix` | 11 | ✅ PASS |
| `internal/coa` | 12 | ✅ PASS |
| `internal/discovery` | 6 | ✅ PASS |
| `internal/cache` | 8 | ✅ PASS |
| `internal/trap` | 11 | ✅ PASS |
| `internal/queue` | 7 | ✅ PASS |
| `internal/config` | 1 | ✅ PASS |
| **Total** | **69+** | ✅ ALL PASS |

---

## 5. Mengapa Go?

- **Concurrency Model**: CSP (Communicating Sequential Processes) cocok untuk I/O jaringan paralel
- **Static Binary**: Satu file biner statis, mudah di-deploy
- **Type Safety & Speed**: Keseimbangan sempurna antara keamanan tipe dan kecepatan
- **Low Memory**: Footprint memori kecil untuk ribuan koneksi
