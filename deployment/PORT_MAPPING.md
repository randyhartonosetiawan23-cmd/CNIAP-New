# Port Mapping Reference - CNIAP Enterprise v2 Development

<!-- 2026-07-20 / Update frontend references / Next.js replaced with Vite + React 19 SPA / Documentation consistency / none -->

**Last Updated**: 2026-07-20  
**Environment**: Development (`docker-compose.dev.yml`)

---

## Public Ports (Accessible from Host Machine)

Ports yang di-bind ke `0.0.0.0` dan bisa diakses dari jaringan lokal:

| Port | Service | Protocol | Purpose | Security Note |
|------|---------|----------|---------|---------------|
| **3000** | Frontend | HTTP | Vite/React UI | Dev LAN access only |
| **8000** | Backend | HTTP | FastAPI REST API | Dev LAN access only |
| **1812** | RADIUS | UDP | Authentication (NAS) | **MUST be public** |
| **1813** | RADIUS | UDP | Accounting (NAS) | **MUST be public** |

> [!IMPORTANT]
> **Production**: Semua port kecuali RADIUS harus di belakang reverse proxy (Nginx/Traefik).  
> Hanya expose port 80/443 ke public internet.

---

## Localhost-Only Ports (127.0.0.1)

Ports yang hanya accessible dari host machine, **TIDAK** dari jaringan:

### Infrastructure Services

| Port | Service | Protocol | Purpose | Access Method |
|------|---------|----------|---------|---------------|
| **5432** | PostgreSQL (TimescaleDB) | TCP | Main Database | `psql` atau PgAdmin |
| **6379** | Redis | TCP | Cache & Sessions | `redis-cli` |
| **5672** | RabbitMQ | AMQP | Message Queue | AMQP clients |
| **15672** | RabbitMQ Management | HTTP | Queue Dashboard | http://localhost:15672 |

**Default Credentials**:
- PostgreSQL: Check `infrastructure.env`
- Redis: Password in `REDIS_PASSWORD` env var
- RabbitMQ: username=`guest`, password=`guest` (dev only!)

### Engine Services (Internal Communication)

| Port | Service | Protocol | Purpose | Backend Access |
|------|---------|----------|---------|----------------|
| **8090** | Rust Engine | HTTP | ML/Analytics API | `http://rust_engine:8090` (internal network) |
| **5514** | Rust Engine | UDP | Syslog DNS | Internal only |
| **8091** | Go Engine | HTTP | Automation API | `http://go_engine:8091` (internal network) |

> [!WARNING]
> **Security**: Engine ports di-localhost-kan untuk Zero Trust compliance.  
> Backend/Frontend mengakses engine via **internal Docker network** (`nms_network_dev`), bukan via host ports.

### Monitoring Services

| Port | Service | Protocol | Purpose | Access Method |
|------|---------|----------|---------|---------------|
| **10051** | Zabbix Server | TCP | Agent Communication | Zabbix agent connects here |
| **8081** | Zabbix Web UI | HTTP | Monitoring Dashboard | http://localhost:8081 |
| **5050** | PgAdmin | HTTP | DB Admin Tool | http://localhost:5050 (profile: `tools`) |

**Zabbix Credentials**: Check `zabbix.env`  
**PgAdmin Credentials**: Check `pgadmin.env`

> [!TIP]
> **Remote Access**: Use SSH tunnel untuk akses localhost ports dari remote machine:
> ```bash
> ssh -L 8081:localhost:8081 user@server
> # Then access http://localhost:8081 di browser lokal
> ```

---

## Internal Docker Network Only

Services berikut **TIDAK memerlukan** port forwarding karena hanya komunikasi via Docker network internal:

### Database Communication
- `db:5432` ← `backend`, `radius`, `rust_engine`, `taskiq_worker`

### Cache Communication  
- `redis:6379` ← `backend`, `go_engine`, `taskiq_*`

### Message Queue
- `rabbitmq:5672` ← `backend`, `taskiq_worker`, `taskiq_scheduler`, `go_engine`

### Service-to-Service
- `backend:8000` ← `frontend` (API proxy via Vite proxy rewrites)
- `rust_engine:8090` ← `backend` (via httpx client dengan internal API key)
- `go_engine:8091` ← `backend` (via httpx client dengan internal API key)

---

## VSCode / IDE Port Forwarding

Jika menggunakan **VSCode Remote - SSH** atau **WSL**, VSCode mungkin otomatis membuat port forward tambahan di port panel.

**Behavior screenshot yang diunggah**:
- Port `3`, `3000`, `8080`, `33821`, dll. → Sebagian dari VSCode auto-forward
- Port dengan status "Auto Forwarded" → Aman, dibuat oleh VSCode untuk convenience
- Port dengan status "User Forwarded" → Manual forward (check apakah masih diperlukan)

**Cara disable auto-forward**:
1. Buka VSCode Command Palette (`Ctrl+Shift+P`)
2. Ketik "Forward a Port"  
3. Klik icon settings → Uncheck "Auto Forward Ports"

> [!NOTE]
> Auto-forwarded ports **tidak membahayakan** selama server hanya di LAN dev. Di production jangan pakai VSCode remote untuk sensitive services.

---

## Port Summary by Service Type

### Critical Services (Always Running)
- **3000** (Frontend), **8000** (Backend), **1812/1813** (RADIUS)
- **5432** (PostgreSQL), **6379** (Redis), **5672** (RabbitMQ)

### Engine Services (Background Processing)
- **8090** (Rust), **8091** (Go) - Localhost only, internal Docker access

### Monitoring (Optional, Start with Profile)
- **10051, 8081** (Zabbix) - Default enabled
- **5050** (PgAdmin) - Requires `--profile tools`

### Total Exposed Ports
- **Public (0.0.0.0)**: 4 ports (Frontend, Backend, RADIUS x2)
- **Localhost (127.0.0.1)**: 7 ports (DB, Cache, Queue, Engines, Monitoring)
- **Internal Network Only**: All other service-to-service communication

---

## Production Deployment Checklist

> [!CAUTION]
> **Before deploying to production**, verify:
> 
> - [ ] All HTTP services behind NGINX/Traefik reverse proxy
> - [ ] PostgreSQL **NOT** exposed to public (private network only)
> - [ ] Redis **NOT** exposed to public (private network only)
> - [ ] RabbitMQ management UI **disabled** or localhost only
> - [ ] Rust/Go engines **NOT** accessible from internet
> - [ ] Zabbix server firewall to trusted IPs only
> - [ ] RADIUS ports **only accessible** from known NAS IPs
> - [ ] SSL/TLS enabled via `SSL_ENABLED=true` environment variable
> - [ ] Change all default passwords (PostgreSQL, Redis, RabbitMQ, Zabbix)
> - [ ] Enable firewall rules (UFW/iptables) untuk drop unexpected ports

---

## Troubleshooting

### Port Already in Use
```bash
# Find process using port
sudo lsof -i :8000
# atau
sudo netstat -tulpn | grep :8000

# Kill process if needed
sudo kill -9 <PID>
```

### Cannot Access Engine from Backend
```bash
# Verify Docker network connectivity
docker exec cniap-v2-core-backend-v2 curl -v http://rust_engine:8090/health

# Expected: {"status":"healthy"} atau similar response
# If fails: Check service is running and healthcheck passes
```

### Cannot Access Localhost Port from Host
```bash
# Verify port is bound correctly
docker ps --format "table {{.Names}}\t{{.Ports}}"

# Expected: See "127.0.0.1:8090->8090/tcp" (localhost binding)
# If shows "0.0.0.0:8090->8090/tcp" → Port masih public (check docker-compose.yml)
```

---

## Change Log

### 2026-01-15 - Security Hardening
- ✅ Secured engine ports: 8090, 8091, 5514 → localhost binding
- ✅ Secured monitoring ports: 10051, 8081 → localhost binding
- ℹ️ Rationale: Reduce attack surface, enforce internal-only access via Docker network
- ℹ️ Impact: External access blocked, internal communication unaffected

### Previous State (Before 2026-01-15)
- Engine ports exposed as `8090:8090` (public accessible)
- No resource limits on frontend container
