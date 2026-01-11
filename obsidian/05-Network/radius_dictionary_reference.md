# RADIUS Dictionary Reference

NMS uses specific attributes to control bandwidth and time limits.

## 1. Standard Attributes (RFC 2865)

| Attribute | Type | Description |
|-----------|------|-------------|
| `Session-Timeout` | Integer | Max time (seconds) before session is disconnected. Used for **Time Quota**. |
| `Idle-Timeout` | Integer | Max time idle before disconnect. Default: 300s. |
| `Acct-Interim-Interval` | Integer | Force NAS to send updates every X seconds. |

## 2. Mikrotik VSAs (Vendor Specific)

| Attribute | Type | Syntax | Description |
|-----------|------|--------|-------------|
| `Mikrotik-Rate-Limit` | String | `rx/tx` | Simple Queue limit. Ex: `5M/10M` (5M Upload, 10M Download). |
| `Mikrotik-Group` | String | `default` | User Profile on RouterOS. |
| `Mikrotik-Address-List` | String | `blocked_users` | Adds user IP to firewall address list dynamically. |

## 3. Ruijie VSAs

| Attribute | Code | Description |
|-----------|------|-------------|
| `Ruijie-Privilege-Level` | 1 | Admin level (0-15). |

## 4. Wispr (Hotspot Standard)
Used for Location based services.
- `Wispr-Location-Id`: Often sent by AP to indicate which tower user is connected to.
