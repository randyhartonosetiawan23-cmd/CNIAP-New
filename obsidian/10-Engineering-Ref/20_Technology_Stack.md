# Technology Stack & Dependencies

<!-- 2026-07-20 / Update tech stack versions / Aligned with current stack: Vite 8, React 19, Tailwind CSS v4, Postgres 18, Redis 8.8, RabbitMQ 4.3, Rust 2024 / Documentation accuracy / none -->

## Core Technologies

### Backend
- **Language**: Python 3.14+
- **Framework**: FastAPI (High-performance web framework)
- **Database ORM**: SQLModel (Pydantic + SQLAlchemy)
- **Migrations**: Alembic
- **Task Queue**: TaskIQ (Broker-agnostic task queue)
- **Containerization**: Docker & Docker Compose

### Frontend
- **Framework**: Vite 8 & React Router v7
- **Library**: React 19
- **Language**: TypeScript
- **Styling**: Tailwind CSS v4
- **State Management**: React Query (TanStack Query)

### High-Performance Engine
- **Language**: Rust (Edition 2024)
- **Purpose**: Handling high-throughput NetFlow/sFlow, DNS syslog telemetry, SNMP, and RADIUS Accounting.
- **Libs**: `tokio` (Async runtime), `sqlx` (Async DB), `serde` (Serialization), `lapin` (RabbitMQ).

### Infrastructure Service
- **Database**: PostgreSQL 18 + TimescaleDB (Time-series optimization)
- **Cache**: Redis 8.8 (Alpine)
- **Message Broker**: RabbitMQ 4.3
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
