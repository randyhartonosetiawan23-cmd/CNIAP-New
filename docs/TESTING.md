# Testing Guide - CNIAP Enterprise v2

## Overview

Sistem testing kami menggunakan **real PostgreSQL database** untuk memastikan hasil test yang valid dan reliable. Semua konfigurasi diambil dari environment variables, **tidak ada hardcoded values**.

## Prerequisites

### Local Development
```bash
# Ensure database services are running
docker-compose -f deployment/docker-compose.dev.yml up -d db redis rabbitmq

# or use Makefile
make dev-up
```

### GitHub Actions
Environment sudah configured otomatis dengan PostgreSQL, Redis, dan RabbitMQ services.

## Running Tests

### Quick Start
```bash
# Run all tests with coverage
make test

# Run tests without coverage (faster)
make test-backend-fast

# Watch mode (auto-rerun on file changes)
make test-backend-watch

# Generate and view coverage report
make test-coverage
```

### Manual pytest Commands
```bash
cd backend

# All tests
uv run pytest

# Specific test file
uv run pytest tests/api/test_validation_comprehensive.py

# Specific test function
uv run pytest tests/api/test_validation_comprehensive.py::TestRequiredFieldValidation::test_missing_required_username

# With coverage
uv run pytest --cov=app --cov-report=html

# Verbose with traceback
uv run pytest -vv --tb=short
```

## Configuration

### Environment Variables

Tests menggunakan environment variables yang sama dengan development:
- Source: `deployment/environments/dev/infrastructure.env`
- Override di `tests/conftest.py` untuk local adjustments

**Key Variables:**
```bash
POSTGRES_SERVER=localhost  # or db (in Docker)
POSTGRES_PORT=5432
POSTGRES_USER=postgres
POSTGRES_PASSWORD=postgres
POSTGRES_DB=db_cniap
REDIS_HOST=localhost
RABBITMQ_HOST=localhost
```

### GitHub Actions Overrides

Untuk GitHub Actions, environment di-load dari deployment files kemudian di-override untuk localhost:

```yaml
# .github/workflows/backend-tests.yml
- name: Load environment configuration
  run: |
    cat deployment/environments/shared/common.env >> $GITHUB_ENV
    cat deployment/environments/dev/infrastructure.env >> $GITHUB_ENV
    echo "POSTGRES_SERVER=localhost" >> $GITHUB_ENV
    # ... other overrides
```

## Test Structure

```
backend/tests/
├── conftest.py           # Global fixtures (db_engine, db_session, auth_client)
├── api/                  # API endpoint tests
│   ├── test_validation_comprehensive.py
│   └── v1/endpoints/     # Per-endpoint tests
├── domains/              # Domain logic tests
│   ├── analytics/
│   ├── identity/
│   └── ...
├── integration/          # Integration tests
│   └── fase2/
├── e2e/                  # End-to-end tests
└── edge_cases/           # Edge case scenarios
```

## Coverage Requirements

- **Target:** 80%+ coverage
- **Measurement:** Real database interactions (not mocked)
- **Reports:** HTML coverage report in `backend/htmlcov/`

### Check Coverage
```bash
# Run with coverage threshold check
uv run pytest --cov=app --cov-fail-under=80

# View detailed coverage report
uv run coverage report

# Open HTML report
xdg-open backend/htmlcov/index.html
```

## Best Practices

### ✅ DO
- Use real database for integration tests
- Load config from environment variables
- Write descriptive test names
- Test both happy path and error cases
- Use fixtures for test data setup

### ❌ DON'T
- Hardcode credentials or connection strings
- Mock database for integration tests (use for unit tests only)
- Skip tests without good reason
- Test implementation details (test behavior, not internals)

## Troubleshooting

### Database Connection Failed
```bash
# Check if database is running
docker ps | grep db

# Start database
docker-compose -f deployment/docker-compose.dev.yml up -d db

# Check database logs
docker logs cniap-v2-db-timescale
```

### Import Errors
```bash
# Reinstall dependencies
cd backend
uv sync

# Verify installation
uv pip list | grep pytest
```

### Slow Tests
```bash
# Run without coverage
make test-backend-fast

# Run specific test file
uv run pytest tests/api/test_validation_comprehensive.py

# Parallel execution (if installed)
uv run pytest -n auto
```

## CI/CD Integration

Tests otomatis berjalan di GitHub Actions untuk setiap:
- Push ke `main` atau `develop`
- Pull Request ke `main` atau `develop`

**Workflow:** `.github/workflows/backend-tests.yml`

**Services Provided:**
- PostgreSQL (TimescaleDB 2.23.1-pg18)
- Redis 8.4.0
- RabbitMQ 4.2

**Coverage:**
- Automatic upload ke Codecov
- HTML report available as artifact

## Dev/Lab RADIUS + MikroTik Validation

Untuk validasi baseline integrasi FreeRADIUS dan MikroTik di Dev/Lab gunakan script berikut:

```bash
# Ensure dev stack is up
make dev-up

# Run validation script
bash scripts/validation/validate_radius_mikrotik_dev.sh
```

Optional environment overrides:

```bash
export RADTEST_USER="loadtest1"
export RADTEST_PASS="LoadTest123!"
export API_BEARER_TOKEN="<admin-jwt>"  # optional, enables authenticated API smoke
```

Script checks:
- Docker compose syntax validity
- Radius container running/healthy
- MikroTik NAS client block exists in `backend/radius-config/clients.conf`
- `radtest` authentication smoke to UDP/1812
- Optional backend API smoke for sessions/count endpoint

## Adding New Tests

### 1. Integration Test Example
```python
import pytest

@pytest.mark.asyncio
async def test_user_creation(async_client, admin_token_headers):
    """Test user creation via API."""
    response = await async_client.post(
        "/api/v1/users/",
        json={"username": "testuser", "email": "test@example.com"},
        headers=admin_token_headers,
    )
    assert response.status_code == 201
```

### 2. Unit Test Example
```python
from app.core.security import verify_password

def test_password_verification():
    """Test password hashing and verification."""
    password = "SecurePass123!"
    hashed = hash_password(password)
    assert verify_password(password, hashed)
    assert not verify_password("wrong", hashed)
```

## Resources

- **pytest Documentation:** https://docs.pytest.org/
- **Coverage.py:** https://coverage.readthedocs.io/
- **uvx/uv:** https://docs.astral.sh/uv/
