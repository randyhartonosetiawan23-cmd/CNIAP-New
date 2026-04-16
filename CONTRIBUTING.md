# Contributing to CNIAP Enterprise

Thank you for considering contributing to CNIAP Enterprise! This document provides guidelines for contributing to the project.

---

## Table of Contents

- [Code of Conduct](#code-of-conduct)
- [Getting Started](#getting-started)
- [Development Workflow](#development-workflow)
- [Coding Standards](#coding-standards)
- [Commit Message Guidelines](#commit-message-guidelines)
- [Pull Request Process](#pull-request-process)
- [Testing Requirements](#testing-requirements)
- [Documentation](#documentation)

---

## Code of Conduct

Please be respectful and constructive in all interactions. We aim to foster an inclusive and welcoming environment.

---

## Getting Started

### Prerequisites

- **Python** 3.13+
- **Rust** 1.92+
- **Go** 1.25+
- **Node.js** 20+ (with pnpm)
- **Docker** & Docker Compose
- **PostgreSQL** 17+ (via Docker)
- **Redis** 8+ (via Docker)

### Setup Development Environment

```bash
# Clone repository
git clone https://github.com/randyhartonosetiawan23-cmd/CNIAP.git
cd CNIAP

# Checkout staging branch
git checkout staging

# Setup backend
cd backend
uv venv
source .venv/bin/activate  # or `.venv\Scripts\activate` on Windows
uv sync --all-extras
cd ..

# Setup frontend
cd frontend
pnpm install
cd ..

# Start services
docker-compose -f deployment/docker-compose.dev.yml up -d
```

---

## Development Workflow

### Branch Strategy

- **`staging`**: Main development branch (current baseline)
- **`production`**: Production-ready code
- **`feature/*`**: New features
- **`fix/*`**: Bug fixes
- **`docs/*`**: Documentation updates

### Creating a Feature Branch

```bash
git checkout staging
git pull origin staging
git checkout -b feature/my-new-feature
```

---

## Coding Standards

### Python (Backend)

- **Style**: PEP 8 (enforced by `black` and `ruff`)
- **Type Hints**: Required (checked by `mypy`)
- **Docstrings**: Google style
- **Max Line Length**: 100 characters

**Run linters**:
```bash
cd backend
uv run black .
uv run ruff check . --fix
uv run mypy app
```

### TypeScript (Frontend)

- **Style**: Airbnb + Next.js best practices
- **Type Safety**: Strict mode enabled
- **Max Line Length**: 100 characters

**Run linters**:
```bash
cd frontend
pnpm lint
pnpm typecheck
```

### Rust (Analytics Engine)

- **Style**: `rustfmt` (default settings)
- **Clippy**: All warnings addressed
- **Unsafe Code**: Requires justification

**Run linters**:
```bash
cd rust_engine
cargo fmt
cargo clippy -- -D warnings
```

### Go (Automation Engine)

- **Style**: `gofmt` + `golangci-lint`
- **Error Handling**: Explicit (no panics in production code)

**Run linters**:
```bash
cd go_engine
go fmt ./...
golangci-lint run
```

---

## Commit Message Guidelines

We follow **Conventional Commits** specification:

```
<type>(<scope>): <subject>

<body>

<footer>
```

### Types

- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation only
- `style`: Code style (formatting, no logic change)
- `refactor`: Code refactoring
- `perf`: Performance improvement
- `test`: Adding/updating tests
- `chore`: Maintenance tasks
- `security`: Security fixes
- `ci`: CI/CD changes

### Examples

```
feat(backend): add anomaly detection API endpoint

Implement FastAPI endpoint for real-time anomaly detection
using Holt-Winters forecasting model.

Closes #123
```

```
fix(go-engine): resolve SNMP timeout on slow devices

Increase SNMP timeout from 5s to 10s for devices with
high latency connections.

Fixes #456
```

### Pre-commit Hook

Install pre-commit hooks:
```bash
pip install pre-commit
pre-commit install
```

---

## Pull Request Process

### 1. Ensure Quality

- [ ] All tests pass (`pytest`, `jest`, `cargo test`, `go test`)
- [ ] Code coverage ≥ 80%
- [ ] Linters pass (no warnings)
- [ ] Documentation updated

### 2. Create Pull Request

- Use the PR template (auto-populated)
- Fill in all sections
- Link related issues
- Request reviews from maintainers

### 3. Code Review

- Address all review comments
- Keep discussion constructive
- Update PR based on feedback

### 4. Merge

- Squash & merge (keep commit history clean)
- Delete feature branch after merge

---

## Testing Requirements

###Minimum Coverage

- **Backend**: 80%+ (enforced by CI)
- **Frontend**: 70%+
- **Engines**: 75%+

### Test Types Required

1. **Unit Tests**: Core logic
2. **Integration Tests**: API endpoints, database interactions
3. **E2E Tests** (if applicable): Critical user flows

### Running Tests

```bash
# Backend
cd backend
uv run pytest tests/ --cov=app --cov-report=term-missing

# Frontend
cd frontend
pnpm test
pnpm test:e2e  # E2E tests

# Rust
cd rust_engine
cargo test

# Go
cd go_engine
go test ./...
```

---

## Documentation

### Required Documentation

- **ADR**: For architectural decisions (see `docs/adr/`)
- **API**: OpenAPI/Swagger (auto-generated)
- **README**: For new modules/features
- **Runbooks**: For operational procedures

### Documentation Style

- Clear and concise
- Include code examples
- Use diagrams for complex architecture (C4, sequence)
- Keep up-to-date with code changes

---

## Security

### Reporting Vulnerabilities

**DO NOT** create public issues for security vulnerabilities.

Contact: `security@campus-nms.local` (see [SECURITY.md](./SECURITY.md))

### Security Best Practices

- Never commit secrets (use `.env` files, gitignored)
- Use `detect-secrets` pre-commit hook
- Run `bandit` (Python) and `pnpm audit` (Node)
- Follow OWASP Top 10 guidelines

---

## License

By contributing, you agree that your contributions will be licensed under the MIT License.

---

## Questions?

- **Slack**: #cniap-dev
- **Email**: dev@campus-nms.local
- **GitHub Discussions**: [Link](https://github.com/randyhartonosetiawan23-cmd/CNIAP/discussions)

---

**Thank you for contributing!** 🎉
