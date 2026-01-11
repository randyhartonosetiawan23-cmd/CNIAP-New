# Feature Matrix

| Category | Feature | Status | Priority | Description |
|----------|---------|--------|----------|-------------|
| **Core Auth** | User Management | ✅ Done | P0 | Create, Read, Update, Delete users. |
| | Role Based Access Control | ✅ Done | P0 | Admin, Operator, User roles. |
| | LDAP Integration | 🚧 Planned | P2 | Sync with University Active Directory. |
| **RADIUS** | Authentication (PAP/CHAP) | ✅ Done | P0 | Basic WiFi authentication. |
| | Accounting (Logs) | ✅ Done | P0 | Track session time and data usage. |
| | CoA (Disconnect) | 🚧 In Progress | P1 | Kick user when quota exceeded. |
| | Dynamic VLAN | ⏳ Pending | P2 | Assign VLAN based on User Role. |
| **Billing** | Prepaid Plans | ✅ Done | P1 | Time-based and Data-based plans. |
| | Payment Gateway | ⏳ Pending | P1 | Integration with Midtrans / Xendit. |
| | Invoice Generation | ✅ Done | P1 | PDF Invoice creation. |
| **Topology** | Visual Map | 🚧 In Progress | P2 | Reactive flow graph of network nodes. |
| | Auto-Discovery | ⏳ Pending | P3 | SNMP Scan to find neighbors. |
| **Monitoring** | Zabbix Integration | ✅ Done | P1 | Sync hosts to Zabbix, view status in NMS. |
| | Real-time Dashboard | 🚧 In Progress | P2 | WebSocket based traffic graphs. |
| **Performance**| Rust Engine | ✅ Done | P0 | Offload heavy RADIUS processing to Rust. |

**Legend**:
- ✅ Done: Implemented and Tested.
- 🚧 In Progress: Currently being developed.
- ⏳ Pending: Scheduled for future milestones.
