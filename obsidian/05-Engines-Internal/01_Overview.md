# Go Engine Architecture
## High-Performance Network Operations

> **Version**: 2.2.0  
> **Last Updated**: 17 Januari 2026  
> **Location**: `/go_engine/`  
> **Tests**: 69+ unit tests passing

---

## 1. Overview

Go Engine adalah layanan mikro berkinerja tinggi yang menangani tugas-tugas **real-time network operations** yang membutuhkan:
- **High Concurrency**: Goroutines untuk operasi paralel
- **Low Latency**: Response time < 100ms
- **Kernel Integration**: eBPF/XDP untuk DDoS protection

### Technology Stack

| Component | Technology | Version |
|-----------|------------|---------|
| **Language** | Go (Golang) | 1.25.5 |
| **SNMP** | gosnmp | Latest |
| **RADIUS** | layeh/radius | Latest |
| **Queue** | amqp091-go | RabbitMQ |
| **eBPF** | cilium/ebpf | Latest |

---

## 2. Capabilities

### 2.1 SNMP Poller (Massive Scale)

Mengumpulkan telemetry dari ratusan perangkat jaringan secara paralel.

| Feature | Implementation | Performance |
|---------|----------------|-------------|
| **Parallel Polling** | Goroutines | 500+ devices < 10s |
| **GetBulk** | Efficient mass collection | 10x faster |
| **Walk** | Full MIB traversal | OID tree |
| **Retry Logic** | Exponential backoff | 3 retries |

```go
// Concurrent SNMP polling
func (s *SNMPService) PollDevices(devices []Device) {
    var wg sync.WaitGroup
    results := make(chan SNMPResult, len(devices))
    
    for _, device := range devices {
        wg.Add(1)
        go func(d Device) {
            defer wg.Done()
            result := s.pollSingleDevice(d)
            results <- result
        }(device)
    }
    
    wg.Wait()
    close(results)
}
```

### 2.2 RADIUS CoA (Change of Authorization)

Menangani pemutusan koneksi dan perubahan bandwidth secara instan.

| Operation | Description | Latency |
|-----------|-------------|---------|
| **Disconnect** | Single user disconnect | < 50ms |
| **Mass Disconnect** | Bulk disconnect | < 500ms |
| **Generic CoA** | Custom attributes | < 100ms |

```go
// CoA Disconnect packet
func (h *CoAHandler) Disconnect(nasIP string, sessionID string) error {
    packet := radius.New(radius.CodeDisconnectRequest, []byte(secret))
    packet.Set(rfc2865.AcctSessionID, sessionID)
    
    response, err := radius.Exchange(context.Background(), packet, nasIP+":3799")
    if err != nil {
        return err
    }
    
    if response.Code != radius.CodeDisconnectACK {
        return errors.New("disconnect failed")
    }
    return nil
}
```

### 2.3 SNMP Trap Receiver

Menerima SNMP trap dari network devices untuk event monitoring.

| Feature | Implementation |
|---------|----------------|
| **UDP Listener** | Port 162 |
| **Source Validation** | Whitelist check |
| **Rate Limiting** | Token bucket |
| **Trap Types** | coldStart, warmStart, linkDown, linkUp, authFail |

### 2.4 Zabbix Integration

Sinkronisasi dengan Zabbix monitoring server.

| Operation | API | Description |
|-----------|-----|-------------|
| **Host Sync** | JSON-RPC | Sync hosts from NMS to Zabbix |
| **Alert Polling** | Background | Poll alerts from Zabbix |
| **Host Groups** | CRUD | Manage host groups |
| **Templates** | Link | Auto-link monitoring templates |

### 2.5 Device Discovery

Scheduled network scanning untuk device baru.

| Feature | Implementation |
|---------|----------------|
| **SNMP Probe** | sysDescr, sysName, sysObjectID |
| **Fingerprinting** | Device type identification |
| **Auto-register** | Add to NMS database |

### 2.6 Zero Touch Provisioning (ZTP)

Auto-provisioning config saat device boot.

| Feature | Implementation |
|---------|----------------|
| **DHCP Integration** | Config distribution |
| **Template System** | Device-specific configs |
| **Redis Cache** | Track provisioned devices |

### 2.7 eBPF/XDP Shield (DDoS Protection)

Akselerasi tingkat kernel untuk memfilter paket berbahaya.

| Feature | Implementation | Performance |
|---------|----------------|-------------|
| **XDP Program** | C program, kernel driver | Line-rate |
| **BPF Maps** | IP blacklist | O(1) lookup |
| **Dynamic Update** | Add/remove IPs | No restart |
| **Metrics** | Packets dropped | Prometheus |

```
                     NETWORK
                        │
                        ▼
              ┌─────────────────┐
              │   NIC Driver    │
              │   (XDP Hook)    │
              └────────┬────────┘
                       │
         ┌─────────────┼─────────────┐
         │             │             │
         ▼             ▼             ▼
    ┌─────────┐  ┌─────────┐  ┌─────────┐
    │  DROP   │  │  DROP   │  │  PASS   │
    │(Blocked)│  │(RateLim)│  │ (OK)    │
    └─────────┘  └─────────┘  └────┬────┘
                                   │
                                   ▼
                            ┌─────────────┐
                            │ Application │
                            │   (Go)      │
                            └─────────────┘
```

---

## 3. Architecture

### 3.1 Project Structure

```
go_engine/
├── cmd/
│   └── main.go              # Entry point
├── internal/
│   ├── cache/               # Redis caching
│   ├── coa/                 # RADIUS CoA handler
│   ├── config/              # Configuration
│   ├── discovery/           # Device discovery
│   ├── queue/               # RabbitMQ consumer
│   ├── snmp/                # SNMP operations
│   ├── trap/                # SNMP trap receiver
│   ├── xdp/                 # eBPF/XDP firewall
│   └── zabbix/              # Zabbix integration
├── vendor/                  # Vendored dependencies
├── go.mod
├── go.sum
└── Dockerfile
```

### 3.2 Communication Flow

```
┌─────────────────────────────────────────────────────────────┐
│                        BACKEND                               │
│  ┌─────────────┐    ┌─────────────┐                         │
│  │   FastAPI   │───>│  RabbitMQ   │                         │
│  │   Backend   │    │   Broker    │                         │
│  └─────────────┘    └──────┬──────┘                         │
└────────────────────────────┼────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────┐
│                       GO ENGINE                              │
│  ┌─────────────┐                                            │
│  │   Queue     │                                            │
│  │  Consumer   │                                            │
│  └──────┬──────┘                                            │
│         │                                                    │
│    ┌────┴────┬────────┬────────┬────────┐                  │
│    ▼         ▼        ▼        ▼        ▼                  │
│ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐              │
│ │ CoA  │ │ SNMP │ │Zabbix│ │ XDP  │ │Discov│              │
│ │Handler│ │Handler│ │Handler│ │Handler│ │Service│           │
│ └──┬───┘ └──┬───┘ └──┬───┘ └──┬───┘ └──┬───┘              │
└────┼────────┼────────┼────────┼────────┼────────────────────┘
     │        │        │        │        │
     ▼        ▼        ▼        ▼        ▼
┌─────────────────────────────────────────────────────────────┐
│                    NETWORK DEVICES                           │
│  ┌─────────┐  ┌─────────┐  ┌─────────┐  ┌─────────┐        │
│  │ Router  │  │ Switch  │  │   AP    │  │   NAS   │        │
│  └─────────┘  └─────────┘  └─────────┘  └─────────┘        │
└─────────────────────────────────────────────────────────────┘
```

---

## 4. Queue Configuration

### 4.1 RabbitMQ Queues

| Queue Name | Handler | Description |
|------------|---------|-------------|
| `go.coa.requests` | HandleDisconnect | Single user disconnect |
| `go.coa.mass` | HandleMassDisconnect | Bulk disconnect |
| `go.coa.generic` | HandleCoAGeneric | Custom CoA attributes |
| `go.snmp.requests` | SNMP Handler | Device polling |
| `go.zabbix.sync` | Zabbix Handler | Host synchronization |
| `go.xdp.block_ip` | XDP Handler | Add IP to blacklist |

### 4.2 Message Format

```json
{
  "action": "disconnect",
  "nas_ip": "192.168.1.1",
  "session_id": "abc123",
  "username": "user@example.com",
  "timestamp": "2026-01-17T10:00:00Z"
}
```

---

## 5. Test Coverage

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
| **Total** | **69+** | ✅ **ALL PASS** |

---

## 6. Configuration

### 6.1 Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `RABBITMQ_URL` | RabbitMQ connection | `amqp://guest:guest@localhost:5672/` |
| `REDIS_URL` | Redis connection | `redis://localhost:6379` |
| `SNMP_COMMUNITY` | SNMP community string | `public` |
| `SNMP_TIMEOUT` | SNMP timeout (seconds) | `5` |
| `COA_SECRET` | RADIUS CoA secret | Required |
| `ZABBIX_URL` | Zabbix API URL | `http://zabbix:8081/api_jsonrpc.php` |
| `ZABBIX_TOKEN` | Zabbix API token | Required |

### 6.2 Config File

```yaml
# config.yaml
server:
  port: 8080
  workers: 4

snmp:
  community: "public"
  timeout: 5s
  retries: 3

coa:
  port: 3799
  secret: "${COA_SECRET}"

xdp:
  interface: "eth0"
  enabled: true
```

---

## 7. API Endpoints

### 7.1 Health & Metrics

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/health` | GET | Health check |
| `/metrics` | GET | Prometheus metrics |

### 7.2 Internal APIs (for Backend)

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/v1/snmp/poll` | POST | Trigger SNMP poll |
| `/api/v1/coa/disconnect` | POST | Disconnect user |
| `/api/v1/zabbix/sync` | POST | Sync hosts |

---

## 8. Why Go?

### 8.1 Advantages

| Aspect | Benefit |
|--------|---------|
| **Concurrency** | CSP model perfect for I/O parallelism |
| **Performance** | Compiled binary, no runtime overhead |
| **Deployment** | Single static binary, easy to deploy |
| **Type Safety** | Compile-time type checking |
| **Memory** | Low memory footprint |
| **Network** | Excellent net/http, low-level network libs |

### 8.2 Goroutine Efficiency

```go
// 500+ concurrent SNMP polls with minimal memory
for _, device := range devices {
    go pollDevice(device)  // Each goroutine ~2KB stack
}
```

---

## 9. Development Guide

### 9.1 Build

```bash
cd go_engine
go build -o main cmd/main.go
```

### 9.2 Test

```bash
go test -v -race ./...
```

### 9.3 Lint

```bash
go vet ./...
staticcheck ./...
```

### 9.4 Run

```bash
./main
# or with config
./main -config config.yaml
```

---

## 10. Docker

### 10.1 Dockerfile

```dockerfile
FROM golang:1.25-alpine AS builder
WORKDIR /app
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -o /go-engine cmd/main.go

FROM alpine:3.19
COPY --from=builder /go-engine /go-engine
ENTRYPOINT ["/go-engine"]
```

### 10.2 Docker Compose

```yaml
go-engine:
  build: ./go_engine
  ports:
    - "8080:8080"
  environment:
    - RABBITMQ_URL=amqp://rabbitmq:5672
    - REDIS_URL=redis://redis:6379
  depends_on:
    - rabbitmq
    - redis
```

---

**Document Version**: 2.2.0  
**Last Updated**: 17 Januari 2026
