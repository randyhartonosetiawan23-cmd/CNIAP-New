# Technology Stack & Dependencies

## Core Technologies

### Backend
- **Language**: Python 3.14+
- **Framework**: FastAPI (High-performance web framework)
- **Database ORM**: SQLModel (Pydantic + SQLAlchemy)
- **Migrations**: Alembic
- **Task Queue**: TaskIQ (Broker-agnostic task queue)
- **Containerization**: Docker & Docker Compose

### Frontend
- **Framework**: Next.js 14 (App Router)
- **Library**: React 18
- **Language**: TypeScript
- **Styling**: TailwindCSS & Shadcn/UI
- **State Management**: React Query (TanStack Query) & Zustand

### High-Performance Engine
- **Language**: Rust (Edition 2021)
- **Purpose**: Handling high-throughput UDP RADIUS packets and SNMP parallel polling.
- **Libs**: `tokio` (Async runtime), `sqlx` (Async DB), `serde` (Serialization).

### Infrastructure Service
- **Database**: PostgreSQL 17 + TimescaleDB (Time-series optimization)
- **Cache**: Redis 8.2 (Alpine)
- **Message Broker**: RabbitMQ 4.2
- **Radius Server**: FreeRADIUS 3.2
- **Monitoring**: Zabbix Support

## Key Dependencies

### Python (`pyproject.toml`)
| Package | Purpose |
|---------|---------|
| `fastapi` | Web Framework |
| `uvicorn[standard]` | ASGI Server |
| `sqlmodel` | ORM & Data Models |
| `alembic` | DB Migrations |
| `taskiq`, `taskiq-rabbitmq` | Background Tasks |
| `redis` | Caching Interface |
| `asyncpg` | Async PostgreSQL Driver |
| `pydantic-settings` | Configuration Management |
| `python-jose[cryptography]` | JWT Token Handling |
| `passlib[bcrypt]` | Password Hashing |

### Development Tools
- **Linting**: `ruff`, `mypy`
- **Testing**: `pytest`, `pytest-asyncio`, `httpx`
- **Security**: `bandit`

### Node.js (`package.json`)
| Package | Purpose |
|---------|---------|
| `next` | React Framework |
| `react`, `react-dom` | UI Library |
| `typescript` | Type Safety |
| `tailwindcss`, `postcss` | Styling |
| `lucide-react` | Icons |
| `axios` / `ky` | HTTP Client |
| `zod` | Schema Validation |
