# CNIAP Enterprise - Backend

> FastAPI-based API Server for Campus Network Intelligence & Automation Platform

## Overview

This is the backend component of CNIAP Enterprise, providing:

- **REST API** - FastAPI with automatic OpenAPI documentation
- **Authentication** - JWT with RBAC, MFA support
- **Database** - PostgreSQL + TimescaleDB with SQLAlchemy
- **Background Tasks** - TaskIQ workers for async processing
- **RADIUS Integration** - FreeRADIUS SQL backend

## Quick Start

```bash
# Install dependencies
uv sync --all-extras

# Run development server
uv run uvicorn app.main:app --reload

# Run tests
uv run pytest
```

## API Documentation

 - **Swagger UI**: <http://localhost:8000/docs>
 - **ReDoc**: <http://localhost:8000/redoc>

## License

MIT License - See [LICENSE](../LICENSE) for details.
