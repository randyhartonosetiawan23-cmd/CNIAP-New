# 🛠️ Development Workflow

## 1. Getting Started

### 1.1 Prerequisites

| Tool | Version | Purpose |
|------|---------|---------|
| Docker | 24+ | Container runtime |
| Docker Compose | 2.x | Multi-container orchestration |
| Make | Any | Build automation |
| Git | 2.x | Version control |
| Node.js | 22+ | Frontend development |
| Python | 3.12 | Backend development |
| Go | 1.23+ | Go Engine development |
| Rust | 1.83+ | Rust Engine development |

### 1.2 Initial Setup

```bash
# Clone repository
git clone <repository-url>
cd campus-nms

# Run setup (copies environment files + build + start)
make setup

# Or manual setup:
cp infrastructure/environments/backend.dev.env.example infrastructure/environments/backend.dev.env

# Start all services
make up

# Verify all services running
make status
```

---

## 2. Makefile Commands Reference

### 2.1 Essential Commands

```mermaid
flowchart LR
    subgraph "Development"
        DEV[make dev]
        UP[make up]
        DOWN[make down]
        STATUS[make status]
    end

    subgraph "Information"
        HELP[make help]
        INFO[make info]
        DASH[make dashboard]
        HEALTH[make health]
    end

    subgraph "Building"
        BUILD[make build]
        REBUILD[make rebuild]
    end

    subgraph "Database"
        MIGRATE[make migrate]
        MIGRATENEW[make migrate-new]
    end
```

### 2.2 Core Commands

| Command | Description | When to Use |
|---------|-------------|-------------|
| `make help` | 📖 Show help menu | First time / reference |
| `make info` | ℹ️ Project info & versions | Check stack versions |
| `make dashboard` | 📊 Service dashboard | Live monitoring |
| `make dev` | 🚀 Full development setup | Start of work |
| `make status` | 📋 Container status table | Quick status check |
| `make health` | 🏥 Health check all services | Verify system health |

### 2.3 Service Control

| Command | Description |
|---------|-------------|
| `make up` | Start all services |
| `make down` | Stop all services (keep volumes) |
| `make down-force` | Force stop (remove orphans) |
| `make restart` | Restart all services |
| `make logs` | View all logs (tail) |
| `make ps` | Docker ps status |

### 2.4 Build Commands

| Command | Description |
|---------|-------------|
| `make build` | Build all images |
| `make build-backend` | Build Python backend |
| `make build-frontend` | Build Next.js frontend |
| `make build-rust` | Build Rust engine |
| `make build-go` | Build Go engine |
| `make rebuild` | Force rebuild + restart |
| `make pull` | Pull latest base images |

### 2.5 Database Commands

| Command | Description |
|---------|-------------|
| `make migrate` | Apply pending migrations |
| `make migrate-new MSG="desc"` | Create new migration |
| `make migrate-down` | Rollback one migration |

### 2.6 Quality & Security

| Command | Description |
|---------|-------------|
| `make lint` | Run all linters (ruff, mypy, eslint) |
| `make fix` | Auto-fix linting issues |
| `make test` | Run all tests (pytest) |
| `make audit` | Security audit dependencies |

### 2.7 Shell Access

| Command | Container |
|---------|-----------|
| `make backend-shell` | Backend Python container |
| `make frontend-shell` | Frontend Node container |
| `make rust-shell` | Rust Engine container |
| `make go-shell` | Go Engine container |
| `make worker-shell` | TaskIQ Worker container |
| `make db-shell` | PostgreSQL psql |
| `make redis-cli` | Redis CLI |
| `make rabbit-shell` | RabbitMQ management |

### 2.8 Log Viewing

| Command | Service |
|---------|---------|
| `make logs-backend` | Backend logs |
| `make logs-frontend` | Frontend logs |
| `make logs-worker` | TaskIQ Worker logs |
| `make logs-scheduler` | TaskIQ Scheduler logs |
| `make logs-rust` | Rust Engine logs |
| `make logs-go` | Go Engine logs |
| `make logs-db` | PostgreSQL logs |
| `make logs-redis` | Redis logs |
| `make logs-rabbit` | RabbitMQ logs |
| `make logs-radius` | FreeRADIUS logs |

### 2.9 Cleanup & Maintenance

| Command | Description |
|---------|-------------|
| `make fix-zombies` | Remove stuck containers |
| `make cleanup` | Prune unused resources |
| `make cleanup-deep` | Deep prune (all unused) |
| `make docker-health` | Docker daemon health |
| `make nuke` | ⚠️ Remove ALL (data included) |

---

## 3. Development Workflow

### 3.1 Feature Development Flow

```mermaid
flowchart TD
    START[Start Feature] --> BRANCH[Create feature branch]
    BRANCH --> CODE[Write code]
    CODE --> TEST[Run tests locally]
    TEST --> LINT[Run linter]
    LINT --> COMMIT[Commit changes]
    COMMIT --> PUSH[Push to remote]
    PUSH --> PR[Create PR]
    PR --> REVIEW[Code review]
    REVIEW --> MERGE[Merge to develop]
```

### 3.2 Branch Naming

```
feature/   – New features (feature/hotspot-oauth)
fix/       – Bug fixes (fix/radius-timeout)
refactor/  – Code refactoring (refactor/auth-module)
docs/      – Documentation (docs/api-reference)
chore/     – Maintenance (chore/update-deps)
```

### 3.3 Commit Message Format

```
<type>(<scope>): <description>

[optional body]

[optional footer]
```

**Types:**
- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation
- `style`: Formatting
- `refactor`: Code restructuring
- `test`: Adding tests
- `chore`: Maintenance

**Example:**
```
feat(auth): add Google OAuth login

- Implement OAuth2 flow with Google
- Add MAC caching in Redis
- Create user_oauth_identities table

Closes #123
```

---

## 4. Backend Development

### 4.1 Project Structure

```
backend/
├── app/
│   ├── api/           # API endpoints (routers)
│   │   └── v1/        # Version 1 API
│   ├── core/          # Core config, security, deps
│   ├── models/        # SQLModel database models (19 entities)
│   ├── schemas/       # Pydantic request/response schemas
│   ├── services/      # Business logic layer
│   ├── tasks/         # TaskIQ async tasks
│   └── utils/         # Utilities and helpers
├── alembic/           # Database migrations
├── tests/             # Test suite
└── pyproject.toml     # Dependencies & config
```

### 4.2 Adding New Endpoint

```python
# 1. Create router in app/api/v1/
# app/api/v1/example.py
from fastapi import APIRouter, Depends
from app.core.deps import get_current_user
from app.schemas.example import ExampleCreate, ExampleResponse

router = APIRouter(prefix="/examples", tags=["Examples"])

@router.post("/", response_model=ExampleResponse)
async def create_example(
    data: ExampleCreate,
    current_user = Depends(get_current_user)
):
    """Create new example."""
    # Implementation
    pass

# 2. Register in app/api/v1/__init__.py
from app.api.v1.example import router as example_router
api_router.include_router(example_router)
```

### 4.3 Adding New Model

```python
# 1. Create model in app/models/
# app/models/example.py
from sqlmodel import SQLModel, Field
from datetime import datetime

class Example(SQLModel, table=True):
    __tablename__ = "examples"

    id: int | None = Field(default=None, primary_key=True)
    name: str = Field(max_length=100)
    created_at: datetime = Field(default_factory=datetime.utcnow)

# 2. Export in app/models/__init__.py
from app.models.example import Example

# 3. Create migration
make migrate-new MSG="add_examples_table"

# 4. Apply migration
make migrate
```

---

## 5. Frontend Development

### 5.1 Project Structure

```
frontend/
├── src/
│   ├── app/           # Next.js App Router pages
│   ├── components/    # React components
│   │   ├── ui/        # Base UI components
│   │   └── features/  # Feature-specific components
│   ├── lib/           # Utilities and helpers
│   ├── hooks/         # Custom React hooks
│   └── stores/        # State management
├── public/            # Static assets
└── package.json
```

### 5.2 Component Conventions

```tsx
// components/features/UserCard.tsx
import { cn } from "@/lib/utils";

interface UserCardProps {
  user: User;
  className?: string;
}

export function UserCard({ user, className }: UserCardProps) {
  return (
    <div className={cn("rounded-lg p-4 bg-card", className)}>
      <h3>{user.name}</h3>
      <p>{user.email}</p>
    </div>
  );
}
```

---

## 6. Engine Development

### 6.1 Rust Engine

```bash
# Build Rust engine
make build-rust

# View Rust logs
make logs-rust

# Shell into Rust container
make rust-shell
```

### 6.2 Go Engine

```bash
# Build Go engine
make build-go

# View Go logs
make logs-go

# Shell into Go container
make go-shell
```

---

## 7. Database Migrations

### 7.1 Migration Workflow

```mermaid
flowchart LR
    MODEL[Modify Model] --> CREATE[Create Migration]
    CREATE --> REVIEW[Review SQL]
    REVIEW --> APPLY[Apply Migration]
    APPLY --> VERIFY[Verify Changes]
```

### 7.2 Commands

```bash
# Create new migration
make migrate-new MSG="add_examples_table"

# Apply migrations
make migrate

# Rollback one migration
make migrate-down

# Show migration history
docker compose exec backend alembic history
```

---

## 8. Testing

### 8.1 Backend Tests

```bash
# Run all tests
make test

# Run specific test file
docker compose exec backend pytest tests/test_auth.py -v

# Run with coverage
docker compose exec backend pytest --cov=app --cov-report=html
```

### 8.2 Test Structure

```python
# tests/test_auth.py
import pytest
from httpx import AsyncClient

@pytest.mark.asyncio
async def test_login_success(client: AsyncClient):
    """Test successful login."""
    response = await client.post("/api/v1/auth/login", json={
        "username": "admin",
        "password": "password123"
    })
    assert response.status_code == 200
    assert "access_token" in response.json()
```

---

## 9. Troubleshooting

### 9.1 Common Issues

| Issue | Solution |
|-------|----------|
| Container keeps restarting | Check `docker logs <container>` |
| Port already in use | `make fix-zombies` or stop conflicting service |
| Migration fails | Check DB connection, review migration SQL |
| Import errors | Ensure `__init__.py` exports correctly |
| CORS errors | Check backend CORS settings |
| RabbitMQ auth error | Check password URL encoding (special chars) |
| Scheduler not starting | Ensure `app.core.scheduler:scheduler` module exists |

### 9.2 Debug Commands

```bash
# Check container status
make status

# View specific logs
make logs-backend

# Shell into container
make backend-shell

# Check network connectivity
docker exec campus_nms_backend_dev ping rabbitmq

# Check disk space
docker system df

# Health check
make health

# Docker daemon health
make docker-health
```

### 9.3 Quick Fixes

```bash
# Fix stuck containers
make fix-zombies

# Force restart everything
make rebuild

# Deep cleanup
make cleanup-deep

# Nuclear option (removes ALL data)
make nuke
```

---

_See also: [../02-ARCHITECTURE/13-ENGINE-ARCHITECTURE.md](../02-ARCHITECTURE/13-ENGINE-ARCHITECTURE.md) for engine details_
