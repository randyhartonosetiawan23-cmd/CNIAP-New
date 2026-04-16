# 2026-12-15 - Go Engine v0.3.0: SNMP & Zabbix

## Summary
Implemented SNMP polling and Zabbix synchronization features in Go Engine.

## New Files Created

### `go_engine/internal/snmp/`
| File | Purpose |
|------|---------|
| `client.go` | SNMP client wrapper using gosnmp (GET/WALK/Bulk) |
| `handler.go` | RabbitMQ handler with concurrent polling |

### `go_engine/internal/zabbix/`
| File | Purpose |
|------|---------|
| `client.go` | Zabbix API client (JSON-RPC, auth, CRUD) |
| `handler.go` | Host/group sync handler |

## Dependencies Added
- `github.com/gosnmp/gosnmp v1.38.0`

## Message Queues
| Queue | Purpose |
|-------|---------|
| `go.snmp.requests` | SNMP polling |
| `go.zabbix.sync` | Zabbix host sync |

## Config Updates
- `docker-compose.dev.yml`: Fixed REDIS_URL with password
- `docker-compose.dev.yml`: SNMP_COMMUNITY from env

## Verification
```
[campus-nms-go-engine v0.3.0] Ready. Waiting for jobs...
- [consumer] go.coa.requests ✓
- [consumer] go.snmp.requests ✓
- [consumer] go.zabbix.sync ✓
```

## Next Steps
- Configure Zabbix server URL in env for sync
- Test SNMP polling with real MikroTik devices
- Frontend testing
