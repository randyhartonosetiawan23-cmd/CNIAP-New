# Otomasi Jaringan & Zero Touch Provisioning (Network Automation)

> **Version**: 2.2.0  
> **Last Updated**: 17 Januari 2026  
> **Status**: ✅ Production Ready  
> **Author**: CNIAP Automation Team

---

Dokumen ini menjelaskan kapabilitas otomasi infrastruktur CNIAP, termasuk manajemen konfigurasi, pemulihan otomatis, *Zero Touch Provisioning* (ZTP), dan integrasi **AWX/Ansible Tower**.

---

## 1. Arsitektur Otomasi Hybrid

CNIAP menggunakan pendekatan **Hybrid Automation** yang menggabungkan kekuatan **Nornir** (real-time) dan **AWX/Ansible** (scheduled/complex):

```
┌──────────────────────────────────────────────────────────────────┐
│                      CNIAP AUTOMATION LAYER                       │
├──────────────────────────────────────────────────────────────────┤
│                                                                   │
│  ┌─────────────────────────┐   ┌─────────────────────────────┐  │
│  │   NORNIR (Real-time)    │   │    AWX/ANSIBLE (Scheduled)  │  │
│  ├─────────────────────────┤   ├─────────────────────────────┤  │
│  │ • ACL Push via Policy   │   │ • Config Backup (Daily)     │  │
│  │ • CoA/Disconnect        │   │ • Firmware Upgrade          │  │
│  │ • ZTP Provisioning      │   │ • Compliance Audit (STIG)   │  │
│  │ • Emergency Rollback    │   │ • Disaster Recovery         │  │
│  │ • Sub-second latency    │   │ • Multi-vendor orchestration│  │
│  └─────────────────────────┘   └─────────────────────────────┘  │
│                                                                   │
└──────────────────────────────────────────────────────────────────┘
```

### Tech Stack Otomasi

| Component | Technology | Purpose |
|-----------|------------|---------|
| **Real-time** | Nornir + Netmiko | ACL push, CoA, ZTP |
| **Scheduled** | AWX/Ansible Tower | Backup, Upgrade, Compliance |
| **Templating** | Jinja2 | Config generation |
| **Driver** | NAPALM, Netmiko | Multi-vendor abstraction |
| **Inventory** | Dynamic (CNIAP API) | Single source of truth |

### Level Otomasi
1. **Level 0 (Manual)**: CLI langsung ke perangkat (Tidak disarankan).
2. **Level 1 (Scripted)**: Script Python ad-hoc (Nornir basic).
3. **Level 2 (Orchestrated)**: CNIAP Policy Engine + AWX (Dashboard-driven).
4. **Level 3 (Autonomous)**: *Self-healing* network berbasis AI/ML.

---

## 2. AWX/Ansible Integration

### Fitur AWX di CNIAP

| Feature | Description |
|---------|-------------|
| **Job Templates** | Pre-configured playbooks untuk backup, upgrade, compliance |
| **Dynamic Inventory** | Device list dari CNIAP `/api/topology/nas` |
| **Webhook Callback** | Notifikasi hasil job ke CNIAP |
| **RBAC Integration** | Hak akses sesuai role CNIAP |

### API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/automation/awx/templates` | GET | List available job templates |
| `/automation/awx/jobs/trigger` | POST | Trigger any job template |
| `/automation/awx/jobs/backup` | POST | Trigger config backup |
| `/automation/awx/jobs/upgrade` | POST | Trigger firmware upgrade |
| `/automation/awx/jobs/{id}/status` | GET | Check job status |
| `/automation/awx/callback` | POST | Webhook callback from AWX |

### Playbooks Tersedia

1. **backup_config.yml** - Backup running config (Cisco, Juniper, MikroTik)
2. **upgrade_firmware.yml** - Firmware upgrade dengan pre/post checks
3. **compliance_check.yml** - Audit STIG/CIS compliance

### Resource Usage

| State | RAM | CPU |
|-------|-----|-----|
| **Idle** | ~300MB | 0% |
| **Active** | ~500MB | 10% |

AWX bersifat **passive** - hanya menggunakan resource saat job dijalankan.

---

## 3. Zero Touch Provisioning (ZTP)

Fitur ZTP memungkinkan perangkat baru dikonfigurasi otomatis tanpa intervensi manual.

### Alur Kerja ZTP
1. **Boot Up**: Perangkat meminta IP via DHCP.
2. **DHCP Option 43/66/67**: CNIAP memberikan URL Boot Script.
3. **Call Home**: Perangkat menghubungi CNIAP Controller.
4. **Identification**: Verifikasi Serial Number/MAC Address.
5. **Provisioning**: Upgrade firmware + push config template.
6. **Verification**: Test konektivitas otomatis.

---

## 4. Manajemen Konfigurasi

### Backup & Versioning
- **Jadwal**: Backup otomatis harian (02:00) via AWX.
- **Versioning**: Git-like history setiap perubahan.
- **Diffing**: Perbandingan visual (side-by-side).

### Compliance Auditing
Pemeriksaan rutin terhadap **Golden Config**:
- `service password-encryption` aktif
- SNMP community string sesuai standar
- Deteksi *Configuration Drift*

---

## 5. Remediasi Otomatis (Self-Healing)

| Skenario | Deteksi | Aksi Otomatis |
|----------|---------|---------------|
| **Port Flapping** | SNMP Trap berulang | Shutdown port sementara |
| **High CPU** | Zabbix > 90% (5 min) | Restart proses, notify admin |
| **Unauthorized VLAN** | Audit rutin | Rollback ke config standar |
| **Compliance Drift** | AWX scheduled audit | Auto-remediation playbook |

---

## 6. Protokol yang Didukung

| Protokol | Port | Penggunaan |
|----------|------|------------|
| **SSH** | 22 | CLI execution |
| **SNMP v2c/v3** | 161 | Monitoring, traps |
| **NETCONF/RESTCONF** | 830/443 | Programmable interface |
| **RADIUS** | 1812/1813 | Authentication |

---

## 7. Konfigurasi Environment

```bash
# backend/deployment/environments/dev/backend.env

# AWX Configuration
AWX_URL=http://awx:8052
AWX_TOKEN=<generate-from-awx-ui>
AWX_CALLBACK_SECRET=<hmac-secret>
AWX_TEMPLATE_BACKUP=1
AWX_TEMPLATE_UPGRADE=2
AWX_TEMPLATE_COMPLIANCE=3
```

> *"Automation is cost cutting by tightening the corners and not cutting them."* — Haresh Sippy
