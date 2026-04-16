# Zabbix Monitoring Integration

## 1. What is Zabbix?
An enterprise-grade monitoring platform.
- **Agent-based & Agentless**: Can use Zabbix Agent (installed on servers) or SNMP/ICMP (for routers).
- **Triggers**: Sophisticated logic for alerts (e.g., "CPU > 80% for 5 mins AND Time is WorkHours").

## 2. Implementation in CNIAP Enterprise
We don't just "run" Zabbix; we **integrate** it.

### A. Automated Host Provisioning
When an Admin adds a new Router in the NMS Dashboard:
1.  Backend creates the Router in PostgreSQL.
2.  Backend triggers a TaskIQ job: `sync_zabbix_host`.
3.  Worker calls Zabbix API (`host.create`) to add the device to Zabbix monitoring automatically.

### B. Single Pane of Glass
The NMS Dashboard displays Zabbix data directly.
- **Graphs**: We proxy Zabbix Graph images or data points to the NMS Frontend.
- **Map**: The Network Topology map shows status colors (Green/Red) based on Zabbix Triggers.

### C. Alerting Pipeline
1.  **Zabbix Trigger**: "Dist-Switch-A is unreachable".
2.  **Action**: Zabbix sends a Webhook to `NMS Backend /api/webhooks/zabbix`.
3.  **NMS Backend**:
    - Creates an "Incident" record.
    - Sends a formatted notification to Telegram/Email via RabbitMQ.
    - Correlates with other events (e.g., "Is the whole site down?").
