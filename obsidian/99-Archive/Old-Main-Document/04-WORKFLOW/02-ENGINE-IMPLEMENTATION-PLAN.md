# Go & Rust Engine Implementation Plan

## Priority: Go Engine First (Option A)

### Phase 1: Go Engine (Week 1-3)
1. **CoA Disconnect** - RFC 5176, UDP :3799
2. **Mass Disconnect** - Batch operations
3. **SNMP Polling** - Interface counters
4. **Zabbix Sync** - Host CRUD

### Phase 2: Rust Engine (Week 4-6)
1. **NetFlow v5** - UDP :2055 collector
2. **5-min Aggregation** - Time windows
3. **Top Talkers** - Real-time stats

## Status: December 2025
- Go Engine: 60% → Target 100%
- Rust Engine: 40% → Target 80%

## Files to Create
### Go Engine
- `internal/coa/coa.go` - CoA client
- `internal/coa/packet.go` - RADIUS packet
- `internal/snmp/poller.go` - SNMP polling
- `internal/zabbix/client.go` - Zabbix API

### Rust Engine
- `src/netflow/mod.rs` - NetFlow module
- `src/netflow/v5.rs` - v5 parser
- `src/aggregator/window.rs` - Time windows
