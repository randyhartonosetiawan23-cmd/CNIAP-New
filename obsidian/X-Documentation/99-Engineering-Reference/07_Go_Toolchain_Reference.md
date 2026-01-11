# Referensi Toolchain Go (Golang) Berkinerja Tinggi

> **Versi Dokumen**: 4.0.0 (Version Accurate) | **Pembaruan Terakhir**: Januari 2026
> **Versi Go**: `1.25.5` | **Fokus**: High Concurrency, SNMP Polling, RADIUS CoA

Dokumen ini adalah standar teknis definitif untuk pengembangan Go Engine di CNIAP versi 2.2.0.

---

## 1. Spesifikasi Versi Teknologi (Q1 2026)

| Komponen | Versi Aktual | Fungsi |
| :--- | :--- | :--- |
| **Go** | `1.25.5` | Compiler & runtime |
| **gosnmp** | `1.42.1` | SNMP v1/v2c/v3 client |
| **amqp091-go** | `1.10.0` | RabbitMQ client |
| **go-redis** | `9.17.2` | Redis client |
| **zerolog** | `1.34.0` | Structured logging |
| **layeh/radius** | `Latest` | RADIUS client (CoA/Disconnect) |
| **google/uuid** | `1.6.0` | UUID generation |
| **golang.org/x/crypto** | `0.46.0` | Cryptographic primitives |

---

## 2. Arsitektur Go Engine

Go Engine menangani:
1.  **SNMP Polling**: Mengumpulkan metrik dari perangkat jaringan.
2.  **RADIUS CoA/Disconnect**: Mengeksekusi Change of Authorization ke NAS.
3.  **Task Consumer**: Memproses task dari RabbitMQ.

### 2.1 Struktur Proyek
```
go_engine/
├── cmd/
│   └── engine/
│       └── main.go       # Entry point
├── internal/
│   ├── config/           # Configuration loader
│   ├── snmp/             # SNMP polling logic
│   │   ├── poller.go
│   │   └── worker.go
│   ├── radius/           # RADIUS CoA logic
│   │   ├── coa.go
│   │   └── disconnect.go
│   ├── messaging/        # RabbitMQ consumer
│   └── worker/           # Worker pool
├── pkg/                  # Public utilities
├── go.mod
├── go.sum
└── Makefile
```

---

## 3. Model Konkurensi

### 3.1 Worker Pool Pattern
Untuk membatasi jumlah goroutine yang berjalan bersamaan.

```go
type WorkerPool struct {
    workers   int
    jobs      chan Job
    results   chan Result
    wg        sync.WaitGroup
}

func NewWorkerPool(workers int, queueSize int) *WorkerPool {
    return &WorkerPool{
        workers: workers,
        jobs:    make(chan Job, queueSize),
        results: make(chan Result, queueSize),
    }
}

func (p *WorkerPool) Start(ctx context.Context) {
    for i := 0; i < p.workers; i++ {
        p.wg.Add(1)
        go p.worker(ctx, i)
    }
}

func (p *WorkerPool) worker(ctx context.Context, id int) {
    defer p.wg.Done()
    for {
        select {
        case <-ctx.Done():
            return
        case job, ok := <-p.jobs:
            if !ok {
                return
            }
            result := processJob(job)
            p.results <- result
        }
    }
}
```

### 3.2 Context Propagation
Setiap operasi I/O WAJIB menghormati `context.Context`.

```go
func PollDevice(ctx context.Context, target string) (*SNMPResult, error) {
    ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
    defer cancel()

    g := &gosnmp.GoSNMP{
        Target:    target,
        Port:      161,
        Version:   gosnmp.Version2c,
        Community: "public",
        Timeout:   time.Duration(5) * time.Second,
        Context:   ctx,
    }

    if err := g.Connect(); err != nil {
        return nil, fmt.Errorf("connect failed: %w", err)
    }
    defer g.Conn.Close()

    result, err := g.Get([]string{".1.3.6.1.2.1.1.1.0"})
    if err != nil {
        return nil, fmt.Errorf("snmp get failed: %w", err)
    }

    return parseResult(result), nil
}
```

---

## 4. Manajemen Memori & GC Tuning

### 4.1 GOMEMLIMIT (Go 1.19+)
```bash
# Konfigurasi Production
export GOMEMLIMIT=2GiB    # Soft memory limit
export GOGC=100           # Default GC trigger ratio
```

### 4.2 Profiling dengan pprof
```go
import _ "net/http/pprof"

func main() {
    go func() {
        log.Println(http.ListenAndServe("localhost:6060", nil))
    }()
    // ...
}
```

Akses: `go tool pprof -http=:8080 http://localhost:6060/debug/pprof/heap`

---

## 5. Structured Logging (zerolog)

```go
import "github.com/rs/zerolog/log"

func main() {
    zerolog.TimeFieldFormat = zerolog.TimeFormatUnix

    log.Info().
        Str("component", "snmp-poller").
        Int("worker_count", 50).
        Msg("Starting Go Engine")
}
```

Output JSON:
```json
{"level":"info","component":"snmp-poller","worker_count":50,"time":1704355200,"message":"Starting Go Engine"}
```

---

## 6. Error Handling

### 6.1 Error Wrapping
```go
if err := snmpClient.Connect(); err != nil {
    return fmt.Errorf("failed to connect to %s: %w", target, err)
}

// Check root cause
if errors.Is(err, context.DeadlineExceeded) {
    log.Warn().Msg("SNMP timeout - device may be unreachable")
}
```

### 6.2 Graceful Shutdown
```go
func main() {
    ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
    defer stop()

    go startPollers(ctx)
    go startConsumer(ctx)

    <-ctx.Done()
    log.Info().Msg("Shutting down gracefully...")
    
    // Wait for cleanup
    time.Sleep(5 * time.Second)
}
```

---

## 7. Build & Optimization

### 7.1 Build Commands
```bash
# Development
go build -o bin/engine ./cmd/engine

# Production (with optimizations)
CGO_ENABLED=0 go build -ldflags="-s -w" -o bin/engine ./cmd/engine

# With race detector (CI only)
go test -race ./...
```

### 7.2 Docker Build
```dockerfile
FROM golang:1.25-alpine AS builder
WORKDIR /app
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -ldflags="-s -w" -o engine ./cmd/engine

FROM alpine:3.20
COPY --from=builder /app/engine /usr/local/bin/
CMD ["engine"]
```

---

## 8. Referensi Eksternal

*   [Go 1.25 Release Notes](https://go.dev/doc/go1.25)
*   [Uber Go Style Guide](https://github.com/uber-go/guide)
*   [gosnmp Documentation](https://github.com/gosnmp/gosnmp)
