# Automation Domain

## Overview

Domain untuk network automation menggunakan Nornir framework. Mendukung backup, push config, dan ad-hoc commands ke multiple vendors.

## Structure

```
app/domains/automation/
├── models/
│   ├── automation_model.py      # Config Templates & Jobs
│   └── ztp_model.py             # ZTP Profiles & Enums
├── services/
│   ├── inventory_plugin.py      # PostgresInventory
│   ├── vendor_factory.py        # Driver selection
│   ├── nornir_service.py        # Main orchestrator
│   ├── connection_pool.py       # SSH pooling
│   ├── job_queue.py             # Async queue
│   ├── automation_service.py    # Legacy service
│   └── ztp_service.py           # ZTP Logic & Redis Sync
├── schemas/
│   └── automation.py            # Pydantic schemas
├── routers/
│   ├── router.py                # Automation API
│   └── ztp_router.py            # ZTP API
└── router.py                    # Router barrel file
```

## Key Components

### NornirService

Main orchestrator untuk automation tasks:
- `backup_device()` - Backup single device
- `backup_all()` - Batch backup dengan filter
- `run_command()` - Execute ad-hoc command
- `push_config()` - Push configuration (with dry_run)

### VendorDriverFactory

Auto-selects optimal driver:
- **NAPALM** untuk Cisco, Juniper, MikroTik (structured data)
- **Netmiko** untuk Ruijie, UniFi, Netgear (raw SSH)

### ConnectionPool

SSH connection management:
- Max 50 connections (configurable)
- 300s idle timeout
- Per-host limits (3 max)
- Background cleanup task

### JobQueue

Async job processing:
- 5 concurrent jobs max
- Priority levels (LOW/NORMAL/HIGH/CRITICAL)
- Per-host rate limiting
- Job status tracking

### ZtpService

Zero-Touch Provisioning Manager:
- **Profile Management**: CRUD untuk `ZtpProfile`.
- **Redis Sync**: Sinkronisasi data profile ke Redis (`ztp:profile:{mac}`) agar bisa dibaca oleh Go Engine dengan latensi rendah.
- **Log Management**: Menyimpan log provisioning dari Go Engine ke Database.

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/automation/backup` | Single device backup |
| POST | `/automation/backup/batch` | Batch backup |
| POST | `/automation/command` | Ad-hoc command |
| POST | `/automation/push` | Config push |
| GET | `/automation/vendors` | List vendors |
| GET | `/automation/ztp` | List ZTP Profiles |
| POST | `/automation/ztp` | Create ZTP Profile |
| DELETE| `/automation/ztp/{id}` | Delete ZTP Profile |

## Dependencies

```toml
nornir>=3.5.0
napalm>=5.1.0
netmiko>=4.6.0
nornir-napalm>=0.5.0
nornir-netmiko>=1.0.1
```

## Related

- [[21-Network-Automation]] - Full documentation
- [[03_Radius_Domain]] - NAS table integration
