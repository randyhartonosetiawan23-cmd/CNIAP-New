# CNIAP Feature Inventory & Gap Analysis

## 1. Backend Domains (Python)
| Domain | Feature Detected | Status in Report | Action Required |
| :--- | :--- | :--- | :--- |
| **Identity** | Auth, RBAC, JWT | ✅ Detailed | None |
| **Hotspot** | Vouchers, Portals | ⚠️ Mentioned | Add "Voucher Generation" Flow |
| **Radius** | Auth, Acct, CoA | ✅ Detailed | None |
| **Topology** | Device Discovery (LLDP?) | ❌ Missing | Add to Ch 4.1 or App C |
| **Billing** | Pricing, Invoicing | ❌ Missing | Add "Billing Cycle" to App C |
| **AI / Analytics** | Prediction Models | ❌ Missing | Add "Traffic Prediction" logic |
| **Automation** | Cleanup Tasks | ✅ Brief | Expand in Ch 4.10 |

## 2. Rust Engine Features
| Module | Capability | Status in Report | Action Required |
| :--- | :--- | :--- | :--- |
| **Anomaly** | DDoS Indication | ✅ Mentioned | Detail algorithms |
| **Prediction** | Traffic Forecasting | ❌ Missing | Add to Ch 4.3 |
| **Websocket** | Real-time Push | ✅ Mentioned | Validated |

## 3. Infrastructure Tasks
| Script | Function | Status |
| :--- | :--- | :--- |
| `radius_maintenance.py` | Dead Session Sweeper | ✅ Added to Ch 4.1 |
| `zabbix_sync.py` | Auto-Register Devices | ❌ Missing | Add to Ch 4.10 |

## Plan of Action
1.  **Expand Lampiran C**: Add "Voucher Specification" and "Billing Policy".
2.  **Update Ch 4.1**: Add "Topology Discovery" & "Zabbix Sync".
3.  **Update Ch 4.3**: Add "AI/Prediction" capabilities of Rust Engine (even if basic).
