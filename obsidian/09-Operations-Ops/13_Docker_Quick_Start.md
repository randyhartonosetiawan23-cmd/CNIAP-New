# 🐳 CNIAP v3.0 - Docker Development Guide

<!-- 2026-07-20 / Update frontend references / Next.js replaced with Vite + React 19 SPA / Documentation consistency / none -->

## Quick Start with Docker

### Development Mode
```bash
# Start all services
make dev-up

# View logs
make dev-logs

# Restart frontend after UI changes
make dev-restart-frontend

# Stop all services
make dev-down
```

### Production Mode
```bash
# Build and start
make prod-up

# Check health
make health

# View logs
make prod-logs
```

### Useful Commands
```bash
# Clean rebuild
make clean && make dev-up

# Shell access
make shell-frontend
make shell-backend

# Database migrations
make migrate

# Run tests
make test-all
```

## Service URLs

- **Frontend**: http://localhost:3000
- **Backend API**: http://localhost:8000
- **API Docs**: http://localhost:8000/docs
- **PostgreSQL**: localhost:5432
- **Redis**: localhost:6379

## Development Workflow

### 1. Start Services
```bash
make dev-up
```

### 2. Watch for Changes
Frontend hot-reload is automatic. For backend changes:
```bash
make dev-restart-backend
```

### 3. Apply UI Changes
After modifying UI components, the Vite dev server will auto-reload.

### 4. Run Linters
```bash
# Frontend
cd frontend && pnpm lint && pnpm type-check

# Backend
cd backend && ruff check . && mypy .
```

## Troubleshooting

### Port Conflicts
If ports are already in use:
```bash
# Check what's using port 3000
lsof -i :3000

# Kill process
kill -9 <PID>
```

### Container Issues
```bash
# Clean slate
make clean-slate

# Rebuild everything
make rebuild
```

### Database Issues
```bash
# Reset database
make clean-slate
make dev-up
make migrate
```

---

**Next**: Continue with page-by-page UI overhaul
