# 📊 Competitive Analysis: CNIAP vs Alternatives

## 1. Executive Summary

Dokumen ini membandingkan **CNIAP** (Campus Network Intelligence & Access Platform) dengan solusi network management dan RADIUS yang populer di industri untuk membantu stakeholder memahami positioning dan keunggulan kompetitif sistem yang dikembangkan.

### Target Comparison

| Category | Solutions |
|----------|-----------|
| **RADIUS Management** | daloRADIUS, RADIUSdesk, Mikrotik User Manager |
| **Network Monitoring** | Zabbix (integrated), PRTG, LibreNMS, Nagios |
| **Vendor-Specific** | Mikrotik The Dude, UniFi Controller |
| **Enterprise NMS** | Cisco DNA Center, Aruba Central |

---

## 2. Comparison Matrix

### 2.1 Feature Comparison - RADIUS Management

| Feature | CNIAP | daloRADIUS | RADIUSdesk | User Manager |
|---------|:----------:|:----------:|:----------:|:------------:|
| **Web GUI** | ✅ Modern React | ⚠️ Legacy PHP | ✅ Modern | ✅ RouterOS |
| **OAuth Login** | ✅ Google/Microsoft | ❌ No | ❌ No | ❌ No |
| **MAC Auto-login** | ✅ Redis cached | ⚠️ SQL only | ✅ Yes | ⚠️ Limited |
| **Voucher System** | ✅ Yes | ✅ Yes | ✅ Yes | ✅ Yes |
| **Multi-Site** | ✅ Yes | ⚠️ Manual | ✅ Yes | ❌ Per-device |
| **REST API** | ✅ Full OpenAPI | ⚠️ Basic | ✅ Yes | ❌ No |
| **Real-time Dashboard** | ✅ WebSocket | ❌ Polling | ⚠️ Limited | ❌ No |
| **Role-based Access** | ✅ Granular RBAC | ⚠️ Basic | ✅ Yes | ⚠️ Basic |
| **Time/Data Quotas** | 🔴 Planned | ✅ Yes | ✅ Yes | ✅ Yes |
| **Bandwidth Limiting** | ✅ Mikrotik attrs | ✅ Yes | ✅ Yes | ✅ Native |
| **802.1X Support** | 📋 Planned | ✅ Yes | ✅ Yes | ❌ No |
| **CoA/Disconnect** | ✅ Via Go Engine | ⚠️ Basic | ✅ Yes | ✅ Native |
| **Audit Logging** | ✅ Full trail | ⚠️ Basic | ✅ Yes | ⚠️ Basic |
| **Multi-Language** | 📋 Planned | ✅ Yes | ✅ Yes | ❌ No |

### 2.2 Feature Comparison - Network Monitoring

| Feature | CNIAP | Zabbix | PRTG | LibreNMS | The Dude |
|---------|:----------:|:------:|:----:|:--------:|:--------:|
| **SNMP Monitoring** | ✅ Via Zabbix | ✅ Native | ✅ Native | ✅ Native | ✅ Native |
| **Auto-Discovery** | ✅ Via Zabbix | ✅ Yes | ✅ Yes | ✅ Yes | ✅ Yes |
| **Custom Dashboards** | ✅ Unified UI | ✅ Yes | ✅ Yes | ✅ Yes | ⚠️ Basic |
| **Alerting** | ✅ Via Zabbix | ✅ Yes | ✅ Yes | ✅ Yes | ⚠️ Basic |
| **Network Maps** | 📋 Planned | ✅ Yes | ✅ Yes | ✅ Yes | ✅ Auto-draw |
| **NetFlow/sFlow** | 📋 Rust Engine | ⚠️ Plugin | ✅ Yes | ✅ Yes | ❌ No |
| **Wireless Clients** | ✅ Via SNMP | ✅ Yes | ✅ Yes | ✅ Yes | ✅ Yes |
| **API Integration** | ✅ Full REST | ✅ JSON-RPC | ⚠️ Basic | ✅ Yes | ❌ No |
| **Historical Data** | ✅ TimescaleDB | ✅ Yes | ✅ Yes | ✅ Yes | ⚠️ Limited |
| **Reports** | 📋 Planned | ✅ Yes | ✅ Yes | ✅ Yes | ❌ No |

### 2.3 Technical Architecture Comparison

| Aspect | CNIAP | daloRADIUS | RADIUSdesk | UniFi |
|--------|:----------:|:----------:|:----------:|:-----:|
| **Language** | Python/Go/Rust | PHP | PHP/NodeJS | Java |
| **Framework** | FastAPI | Custom | Custom | Custom |
| **Database** | TimescaleDB | MySQL | MySQL | MongoDB |
| **Async Support** | ✅ Native | ❌ No | ⚠️ Limited | ✅ Yes |
| **Message Queue** | RabbitMQ | ❌ None | Redis | ❌ None |
| **Caching** | Redis | ❌ None | Redis | ❌ Internal |
| **Containerized** | ✅ Docker | ⚠️ Manual | ✅ Docker | ⚠️ Vendor |
| **Microservices** | ✅ Yes | ❌ Monolith | ⚠️ Partial | ❌ Monolith |
| **Scalability** | ✅ Horizontal | ❌ Vertical | ⚠️ Limited | ⚠️ Vendor |

---

## 3. Detailed Comparison by Product

### 3.1 daloRADIUS

| Aspect | daloRADIUS | CNIAP | Winner |
|--------|------------|------------|--------|
| **Maturity** | 15+ years | New | daloRADIUS |
| **Community** | Large | N/A | daloRADIUS |
| **UI/UX** | Legacy Bootstrap 3 | Modern React 19 | CNIAP |
| **Performance** | PHP sync | Python async | CNIAP |
| **OAuth/SSO** | No | Google/Microsoft | CNIAP |
| **API Design** | Limited/undocumented | OpenAPI Spec | CNIAP |
| **Audit Trail** | Basic logging | Full OWASP-compliant | CNIAP |
| **Monitoring Integration** | Manual | Zabbix native | CNIAP |

**daloRADIUS Pros:**
- ✅ Mature, battle-tested (15+ years)
- ✅ Large community & documentation
- ✅ Works out of the box
- ✅ Multi-language support

**daloRADIUS Cons:**
- ❌ Legacy PHP codebase (hard to maintain)
- ❌ No async processing (blocking I/O)
- ❌ No OAuth/SSO integration
- ❌ Limited API capabilities
- ❌ No real-time dashboard
- ❌ No monitoring integration

**Verdict:** CNIAP lebih cocok untuk institusi yang membutuhkan OAuth SSO, modern API, dan integrasi monitoring. daloRADIUS cocok untuk deployment cepat tanpa custom requirements.

---

### 3.2 RADIUSdesk

| Aspect | RADIUSdesk | CNIAP | Winner |
|--------|------------|------------|--------|
| **Open Source** | Yes (with paid add-ons) | Yes | Tie |
| **Multi-realm** | Yes | Planned | RADIUSdesk |
| **Mesh Support** | Yes (for mesh networks) | N/A | RADIUSdesk |
| **OAuth** | No | Yes | CNIAP |
| **Monitoring** | Separate | Integrated | CNIAP |
| **Architecture** | PHP + NodeJS | Python + Go + Rust | CNIAP |

**RADIUSdesk Pros:**
- ✅ Good UI for WISP/ISP
- ✅ Mesh network support
- ✅ Multi-realm federation
- ✅ Active development

**RADIUSdesk Cons:**
- ❌ Mixed PHP/NodeJS (complexity)
- ❌ No OAuth integration
- ❌ Separate monitoring needed
- ❌ Commercial features locked

**Verdict:** RADIUSdesk bagus untuk WISP/ISP dengan mesh networks. CNIAP lebih cocok untuk campus environment dengan OAuth dan unified monitoring.

---

### 3.3 Mikrotik User Manager

| Aspect | User Manager | CNIAP | Winner |
|--------|--------------|------------|--------|
| **Price** | Included with RouterOS | Free/Open Source | Tie |
| **Mikrotik Integration** | Native | Via RADIUS | User Manager |
| **Multi-vendor** | Mikrotik only | Any NAS | CNIAP |
| **Web UI** | RouterOS Web | Modern React | CNIAP |
| **OAuth** | No | Yes | CNIAP |
| **Scalability** | Per-device | Centralized | CNIAP |
| **Reporting** | Basic | Advanced | CNIAP |
| **API** | None | Full REST | CNIAP |

**User Manager Pros:**
- ✅ Free with RouterOS license
- ✅ Native Mikrotik integration
- ✅ Zero additional infrastructure
- ✅ Simple for small deployments

**User Manager Cons:**
- ❌ Mikrotik-only (vendor lock-in)
- ❌ No OAuth/SSO
- ❌ No centralized management
- ❌ Limited reporting
- ❌ No API for automation

**Verdict:** User Manager bagus untuk 1-2 Mikrotik dengan <100 users. CNIAP wajib untuk multi-vendor, centralized, atau 500+ users.

---

### 3.4 Mikrotik The Dude

| Aspect | The Dude | CNIAP | Winner |
|--------|----------|------------|--------|
| **Network Mapping** | Auto-draw | Planned | The Dude |
| **Multi-vendor** | Yes (SNMP) | Yes | Tie |
| **RADIUS Management** | No | Yes | CNIAP |
| **Platform** | Windows client | Web (any platform) | CNIAP |
| **Price** | Free | Free | Tie |
| **Scalability** | Limited | Enterprise | CNIAP |
| **API** | None | Full REST | CNIAP |

**The Dude Pros:**
- ✅ Free
- ✅ Auto-network mapping (best in class)
- ✅ Simple to use
- ✅ Multi-vendor SNMP

**The Dude Cons:**
- ❌ Windows-only (client)
- ❌ No RADIUS management
- ❌ No AAA functionality
- ❌ No web interface
- ❌ Limited scalability

**Verdict:** The Dude untuk network visualization, CNIAP untuk complete AAA + Monitoring. Bisa digunakan bersamaan.

---

### 3.5 Zabbix (Our Integration Partner)

| Aspect | Zabbix Standalone | CNIAP + Zabbix | Winner |
|--------|-------------------|---------------------|--------|
| **Monitoring** | Excellent | Via integration | Tie |
| **RADIUS/AAA** | None | Full | CNIAP |
| **Unified Dashboard** | Zabbix only | Combined | CNIAP |
| **User Management** | Separate | Integrated | CNIAP |
| **Learning Curve** | High | Medium | CNIAP |

**Why Integrate vs Replace:**
- CNIAP **uses** Zabbix for monitoring (best-in-class)
- CNIAP **adds** AAA, hotspot, and unified management
- Single dashboard untuk network + users

---

## 4. Unique Selling Points (USP) CNIAP

### 4.1 Technical Advantages

| USP | Description | Competitor Gap |
|-----|-------------|----------------|
| **OAuth SSO** | Google/Microsoft login for students/staff | No competitor has native OAuth |
| **MAC Auto-login** | Redis-cached MAC → instant reconnect | Most use SQL (slower) |
| **Unified Platform** | AAA + Monitoring + Hotspot in one | Others need 3+ tools |
| **Modern Stack** | Python 3.12 async, React 19, TimescaleDB | Most use legacy PHP |
| **Async-First** | TaskIQ + RabbitMQ for background jobs | Others block on requests |
| **Multi-Engine** | Python + Go + Rust for optimal perf | Single language limitations |
| **Time-Series DB** | TimescaleDB for analytics | Standard RDBMS limits |
| **API-First** | Full OpenAPI spec, REST everywhere | Most have limited APIs |

### 4.2 Business Advantages

| USP | Benefit |
|-----|---------|
| **Open Source** | No vendor lock-in, full customization |
| **Modern UI** | Reduced training time, better UX |
| **Scalable** | Grows with institution (2k → 20k users) |
| **Integrated** | Single pane of glass operations |
| **Audit-Ready** | OWASP compliance, full logging |
| **Custom-Built** | Tailored for Indonesian campus environment |

### 4.3 For Politala Specifically

| Feature | Benefit for Politala |
|---------|---------------------|
| **Google OAuth** | Students login with @mhs.politala.ac.id |
| **Policy by group** | Mahasiswa vs Dosen bandwidth policies |
| **Multi-site** | Gedung A, B, C unified management |
| **Voucher system** | Guest access for seminars/events |
| **Zabbix integration** | Leverage existing monitoring investment |

---

## 5. When NOT to Use CNIAP

| Scenario | Recommendation |
|----------|----------------|
| Single Mikrotik, <50 users | Use User Manager (free, simple) |
| ISP/WISP with billing | Consider RADIUSdesk |
| Only network monitoring | Use Zabbix/LibreNMS directly |
| Enterprise 50k+ users | Consider commercial (Cisco ISE) |
| Windows-only environment | The Dude might be simpler |

---

## 6. Conclusion & Recommendation

### For Campus/University Environment:

| Requirement | CNIAP Fit |
|-------------|---------------|
| OAuth SSO for students | ✅ **Best fit** |
| Multi-site campus | ✅ **Best fit** |
| 500-20,000 users | ✅ **Best fit** |
| Budget constraints | ✅ **Open source** |
| Unified AAA + Monitoring | ✅ **Unique offering** |
| Modern, maintainable code | ✅ **Best fit** |

### Summary:

> **CNIAP** adalah solusi yang tepat untuk institusi pendidikan yang membutuhkan:
> - OAuth SSO integration
> - Modern web interface
> - Scalable architecture
> - Unified AAA + Monitoring

> Untuk deployment sederhana (single device, <100 users), solusi legacy seperti User Manager atau daloRADIUS masih relevan.

---

_Document Version: 1.0_
_Last Updated: 2025-12-13_
_Author: CNIAP Development Team_
