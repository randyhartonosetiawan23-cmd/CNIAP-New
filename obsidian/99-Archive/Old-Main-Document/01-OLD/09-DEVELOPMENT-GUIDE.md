# 🛠️ Development Guide

## 1. Getting Started

### Prerequisites

- **OS**: Linux (Ubuntu 22.04+ recommended) or WSL2
- **Docker**: Engine 24+ & Compose v2+
- **Python**: 3.12+ (for local IDE support)
- **Node.js**: 20 LTS (for local frontend dev)
- **Make**: Standard GNU Make

### Initial Setup

```bash
# 1. Clone the repository
git clone https://github.com/politala-campus/nms.git
cd nms

# 2. Setup environment files
cp infrastructure/environments/backend.dev.env.example infrastructure/environments/backend.dev.env
# Edit secrets in the new file

# 3. Start development environment
make dev
```

---

## 2. Typical Workflows

### 2.1 Backend Development (FastAPI)

**Running Locally (Docker):**
The `backend` volume is mounted, so code changes reload automatically.

```bash
# Modify file -> Auto reload
# Check logs:
make logs-backend
```

**Creating a Migration:**
When you modify a model in `backend/app/models/`:

```bash
# 1. Create migration script
make migrate-new m="add_ipv6_to_subnets"

# 2. Review generated file in backend/alembic/versions/

# 3. Apply migration
make migrate
```

**Running Tests:**

```bash
# Run all tests
make test

# Run specific test file
docker compose -f infrastructure/docker-compose.dev.yml exec backend pytest tests/test_auth.py
```

### 2.2 Frontend Development (Next.js)

**Running Locally:**
The `frontend` container also supports hot-reload.
Alternatively, run locally for faster feedback:

```bash
cd frontend
npm install
npm run dev
```

**Adding a Component:**

1. Create `src/components/MyComponent.tsx`.
2. Apply Tailwind classes.
3. Import in `src/app/page.tsx`.

### 2.3 Documentation Updates

- Update docstrings in Python code.
- Update `obsidian/` documentation if architecture changes.
- Regenerate structure maps if directories change.

---

## 3. Coding Standards

### 3.1 Python (Backend)

- **Linter**: Ruff (Strict mode).
- **Formatter**: Black (via Ruff).
- **Type Hints**: MyPy strict mode. **Required** for all function signatures.
- **Docstrings**: Google style.

```python
def calculate_quota(user_id: int, plan: InternetPlan) -> int:
    """Calculates remaining quota for a user.

    Args:
        user_id: The ID of the user.
        plan: The internet plan object.

    Returns:
        Remaining bytes as integer.
    """
    ...
```

### 3.2 TypeScript (Frontend)

- **Linter**: ESLint + Prettier.
- **Strict Mode**: `strict: true` in tsconfig.
- **Components**: Functional components with Typed Props.

```typescript
interface ButtonProps {
  label: string;
  variant?: "primary" | "secondary";
  onClick: () => void;
}

export function Button({ label, variant = "primary", onClick }: ButtonProps) {
  // ...
}
```

### 3.3 Git Commit Messages (Conventional Commits)

- `feat: add new internet plan module`
- `fix: resolve jwt token expiry issue`
- `docs: update API documentation`
- `refactor: optimize radius query performance`
- `chore: bump dependencies`

---

## 4. Troubleshooting

### 4.1 "Container not starting"

Check logs first:

```bash
docker compose -f infrastructure/docker-compose.dev.yml logs <service_name>
```

Common issues:

- Port conflict (check if 8000, 3000, 5432 are free).
- Missing env vars (check `infrastructure/environments/backend.dev.env`).

### 4.2 "Database connection failed"

- Ensure `db` container is healthy (`make status`).
- Check `DATABASE_URL` matches Docker service name (`db`).

### 4.3 "Permission denied on volumes"

Fix ownership of data directories:

```bash
sudo chown -R $USER:$USER infrastructure/volumes/
```

### 4.4 "Alembic migration stuck"

If migration heads are desynchronized:

```bash
# Force current head
docker compose ... exec backend alembic stamp head
```

### 4.5 "RabbitMQ not ready"

RabbitMQ takes 30-60 seconds to start. If backend fails:

```bash
# Wait for RabbitMQ health check
make status  # Check rabbitmq is "healthy"
make restart  # Restart dependent services
```

### 4.6 "Redis connection refused"

- Verify `REDIS_PASSWORD` matches in env file.
- Check Redis is running: `docker compose logs redis`.

---

## 5. Go Engine Development

The Go Engine handles automation tasks: config deployment, CoA, SNMP polling.

### 5.1 Directory Structure

```
go_engine/
├── cmd/engine/main.go    # Entry point
├── internal/health/      # Health check handler
├── pkg/                  # Shared packages (future)
├── Dockerfile
└── go.mod
```

### 5.2 Local Development

```bash
# Shell into container
make go-shell

# Or run locally (requires Go 1.24+)
cd go_engine
go run ./cmd/engine/
```

### 5.3 Environment Variables

| Variable       | Default                              | Description          |
| -------------- | ------------------------------------ | -------------------- |
| `RABBITMQ_URL` | `amqp://user:password@rabbitmq:5672` | Message queue        |
| `REDIS_URL`    | `redis://:password@redis:6379`       | Cache                |
| `SNMP_TIMEOUT` | `5`                                  | SNMP timeout seconds |
| `SSH_TIMEOUT`  | `30`                                 | SSH timeout seconds  |
| `LOG_LEVEL`    | `info`                               | debug/info/warn      |

---

## 6. Rust Engine Development

The Rust Engine handles high-throughput telemetry: NetFlow/IPFIX, sFlow collection.

### 6.1 Directory Structure

```
rust_engine/
├── src/
│   ├── main.rs           # Actix-web server
│   ├── netflow.rs        # NetFlow parser
│   └── models.rs         # Data structures
├── Cargo.toml
└── Dockerfile
```

### 6.2 Local Development

```bash
# Shell into container
make rust-shell

# Or run locally (requires Rust 1.82+)
cd rust_engine
cargo run
```

### 6.3 Testing

```bash
# Run tests
cargo test

# With coverage
cargo tarpaulin --out Html
```

---

## 7. Deployment (Production)

### 7.1 Pre-Flight Check

- [ ] All tests passed (`make test`).
- [ ] No high-severity security issues (`pip-audit`).
- [ ] Secrets updated for production.
- [ ] `docker-compose.prod.yml` configured.

### 7.2 Build & Deploy

```bash
# Build optimized images
docker compose -f infrastructure/docker-compose.prod.yml build

# Start production stack
docker compose -f infrastructure/docker-compose.prod.yml up -d
```

### 7.3 Post-Deploy

- Monitor logs for startup errors.
- Verify health endpoints.
- Check Zabbix dashboard.

---

_This guide ensures consistency across the development team. Update it as workflows evolve._
