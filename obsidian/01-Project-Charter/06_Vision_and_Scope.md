# Vision & Scope: CNIAP Enterprise v2.3.0

## 1. Vision
To create a standard-compliant, secure, and high-performance **Network Management System** specifically tailored for University Campuses. Unlike generic tools (Zabbix/Nagios which focus only on monitoring) or ISP tools (RADIUSdesk which focus only on billing), CNIAP Enterprise integrates- **Automated Billing**: Integration with Midtrans/Xendit for seamless voucher purchase.
- **Microservices-ready**: Modular design allowing independent scaling of components.

## 2. Key Performance Indicators (KPIs)
How do we measure success?

| Metric | Target | Description |
|--------|--------|-------------|
| **Uptime** | 99.9% | Max 43 mins downtime per month. |
| **Login Latency** | < 2s | Time from clicking "Login" to Internet Access. |
| **Concurrent Users** | 1000+ | System must handle 1000 active students simultaneously. |
| **Deployment Time** | < 5m | Fresh install using `docker compose up` must be fast. |

## 3. Scope of WorkDifferentiators
| Feature | Generic NMS (Zabbix) | ISP Billing (RADIUSdesk) | CNIAP Enterprise |
|---------|----------------------|--------------------------|------------|
| Monitoring | ✅ Excellent | ❌ Basic | ✅ Integrated (via Zabbix) |
| Billing | ❌ None | ✅ Excellent | ✅ Student Quota/Plan |
| Identity | ❌ None | ⚠️ Manual | ✅ LDAP/Academic Sync |
| Security | ⚠️ Basic | ⚠️ Basic | ✅ **Secure SDLC / Zero Trust** |

## 3. Scope
### Included (MVP)
- RADIUS Auth/Acct for WiFi.
- User Management (Student/Lecturer).
- Billing (Voucher/Payment Gateway).
- Basic Monitoring (Up/Down status).

### Excluded (v2.3.0)
- Layer 1 Mapping (Physical Cable Management).
- AI-based Intrusion Detection (IDS).
