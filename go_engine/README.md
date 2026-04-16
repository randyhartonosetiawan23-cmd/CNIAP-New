# Go Engine — CNIAP Enterprise v2.3.0

High-performance network operations engine written in Go 1.26.

## Purpose

Handles latency-sensitive network operations that benefit from Go's concurrency model:

| Module | Description |
|--------|-------------|
| `coa/` | RADIUS Change of Authorization (CoA) & Disconnect Messages |
| `snmp/` | SNMP polling, trap receiver, and device monitoring |
| `xdp/` | eBPF/XDP-based packet processing (Linux kernel bypass) |
| `ztp/` | Zero Touch Provisioning for network devices |
| `discovery/` | Network device auto-discovery |
| `zabbix/` | Zabbix monitoring integration |
| `accounting/` | RADIUS accounting packet processing |
| `trap/` | SNMP trap handler |
| `queue/` | RabbitMQ message queue consumer/producer |
| `cache/` | Redis cache integration |

## Architecture

```
cmd/
├── main.go              # Entry point + gRPC/HTTP server
├── integration_test.go  # Integration test suite
└── verify_snmp/         # SNMP verification tooling
internal/
├── coa/           # CoA disconnect & reauthentication
├── snmp/          # SNMP v2c/v3 operations
├── xdp/           # eBPF programs & loader
├── ztp/           # DHCP option 66/67, TFTP
├── discovery/     # CDP/LLDP/ARP scanning
├── zabbix/        # Zabbix API client
├── accounting/    # RADIUS accounting
├── trap/          # SNMP trap receiver
├── queue/         # RabbitMQ integration
├── cache/         # Redis client
├── config/        # Configuration management
└── utils/         # Shared utilities
```

## Communication

- **Backend → Go Engine**: RabbitMQ messages (CoA requests, config push jobs)
- **Go Engine → Backend**: RabbitMQ result messages + Redis state cache
- **Protocol**: gRPC for synchronous calls, AMQP for async tasks

## Build & Run

```bash
# Build
go build -o go_engine ./cmd/main.go

# Run (requires RabbitMQ + Redis)
./go_engine

# Test
go test ./... -v -count=1

# Docker
docker build -t cniap-go-engine .
```

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `RABBITMQ_URL` | `amqp://guest:guest@rabbitmq:5672/` | RabbitMQ connection |
| `REDIS_URL` | `redis://redis:6379/0` | Redis connection |
| `GRPC_PORT` | `50051` | gRPC server port |
| `LOG_LEVEL` | `info` | Log verbosity |
