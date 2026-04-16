# 🏗️ Deployment View & Data Persistence

## 1. Containerized Architecture
CNIAP is deployed as a suite of microservices using Docker and Kubernetes. The system is designed for high availability and modular scaling.

### Core Services
- **Backend**: FastAPI workers (`deployment/charts/cniap/templates/backend-deployment.yaml`)
- **Frontend**: Next.js App Router (`deployment/charts/cniap/templates/frontend-deployment.yaml`)
- **Rust Engine**: High-performance RADIUS/SNMP processing (`deployment/charts/cniap/templates/rust-engine-deployment.yaml`)
- **Go Engine**: Low-level protocol daemon (`deployment/charts/cniap/templates/go-engine-daemonset.yaml`)
- **Worker**: Async task processing (`deployment/charts/cniap/templates/worker-deployment.yaml`)

---

## 2. Data Persistence (Docker Volumes)
Critical data is stored on persistent volumes to ensure survival across container lifecycles.

| Volume Name | Service | Mount Path | Description |
|-------------|---------|------------|-------------|
| `postgres_data` | TimescaleDB | `/var/lib/postgresql/data` | Relational & Time-series data |
| `redis_data` | Redis | `/data` | Session cache & Task queue broker |
| `rabbitmq_data`| RabbitMQ | `/var/lib/rabbitmq` | Message definitions & Persistence |
| `grafana_data` | Grafana | `/var/lib/grafana` | Custom dashboards & Datasources |
| `zabbix_data`  | Zabbix | `/var/lib/zabbix` | Infrastructure monitoring metrics |

---

## 3. Network Orchestration
- **Ingress Controller**: Traefik/Nginx handles SSL termination and routing via `deployment/charts/cniap/templates/ingress.yaml`.
- **Service Mesh**: internal communication via RabbitMQ (AMQP) and Redis (PubSub).
- **ZTA Enforcement**: All internal API calls require `X-API-Key` or Internal Service Tokens.

---

## 4. Environment Management
Configurations are isolated per environment in `deployment/environments/`:
- **dev**: Local development overrides.
- **staging**: Pre-production validation.
- **prod**: Hardened production settings (sealed secrets).

> [!NOTE]
> Backup and Restore procedures are located in `deployment/scripts/backup.sh`.
