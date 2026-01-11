# Risk Register (Mitigation Strategy)

## 1. Technical Risks

| Risk ID | Description | Probability | Impact | Mitigation Strategy |
|---------|-------------|-------------|--------|---------------------|
| **TR-01** | **RADIUS Server Crash** | Low | Critical | **High Availability**: Run 2 instances of RADIUS containers. Restart policy `always`. |
| **TR-02** | **Database Corruption** | Low | Critical | **Backups**: Daily `pg_dump` to external storage. Volume persistence. |
| **TR-03** | **Network Loop (Broadcast Storm)** | Medium | High | **STP**: Enable RSTP on all switches. Loop Guard on edge ports. |

## 2. Operational Risks

| Risk ID | Description | Probability | Impact | Mitigation Strategy |
|---------|-------------|-------------|--------|---------------------|
| **OR-01** | **Power Outage** | High | High | **UPS**: Ensure Server & Core Switch are on UPS (1 hour runtime). |
| **OR-02** | **Voucher Fraud** | Medium | Medium | **Audit Logs**: Track every voucher generation event. Unique Codes. |

## 3. Business Risks

| Risk ID | Description | Probability | Impact | Mitigation Strategy |
|---------|-------------|-------------|--------|---------------------|
| **BR-01** | **Hardware Price Hike** | Medium | Medium | **Virtualization**: Rely more on VM/Docker than physical appliances. |
