# CI/CD Pipeline
## GitHub Actions Workflow CNIAP v1.0.0-RC1

<!-- 2026-07-20 / Update frontend references / Next.js replaced with Vite + React 19 SPA / Documentation consistency / none -->

> **Version**: 2.2.0  
> **Last Updated**: 20 Juli 2026  
> **Status**: ✅ Production Ready

---

## 1. Overview

CNIAP menggunakan GitHub Actions untuk CI/CD pipeline yang komprehensif, menerapkan quality gates di seluruh komponen monorepo polyglot.

### Pipeline Characteristics

| Aspect | Implementation |
|--------|----------------|
| **Trigger** | Push, Pull Request, Manual |
| **Architecture** | Monorepo with path filters |
| **Parallelization** | Independent jobs run parallel |
| **Caching** | UV (Python), pnpm, Go, Cargo |
| **Security Scanning** | SAST, DAST, Container Scan |

---

## 2. Pipeline Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           CI/CD PIPELINE v2.0                                │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  ┌──────────────────────── TRIGGER ─────────────────────────┐              │
│  │  Push (main, develop)  │  Pull Request  │  Manual Dispatch │              │
│  └──────────────────────────────────────────────────────────┘              │
│                                   │                                         │
│                                   ▼                                         │
│  ┌──────────────────────── DETECT CHANGES ──────────────────┐              │
│  │  paths-filter: backend, frontend, go_engine, rust_engine  │              │
│  └──────────────────────────────────────────────────────────┘              │
│                                   │                                         │
│       ┌───────────────────────────┼───────────────────────────┐            │
│       │                           │                           │            │
│       ▼                           ▼                           ▼            │
│  ┌─────────────┐           ┌─────────────┐           ┌─────────────┐      │
│  │  BACKEND    │           │  FRONTEND   │           │  ENGINES    │      │
│  │  QUALITY    │           │   BUILD     │           │  (Go/Rust)  │      │
│  │             │           │             │           │             │      │
│  │ • Ruff Lint │           │ • ESLint    │           │ • Go Test   │      │
│  │ • Mypy      │           │ • TypeCheck │           │ • Cargo Test│      │
│  │ • Pytest    │           │ • Vitest    │           │ • Build     │      │
│  │ • Coverage  │           │ • Build     │           │             │      │
│  └──────┬──────┘           └──────┬──────┘           └──────┬──────┘      │
│         │                         │                         │             │
│         └─────────────────────────┼─────────────────────────┘             │
│                                   │                                        │
│                                   ▼                                        │
│  ┌──────────────────────── SECURITY SCAN ────────────────────┐            │
│  │                                                            │            │
│  │  ┌───────────┐  ┌───────────┐  ┌───────────┐             │            │
│  │  │   SAST    │  │   DAST    │  │  TRIVY    │             │            │
│  │  │ (Semgrep) │  │  (ZAP)    │  │(Container)│             │            │
│  │  └───────────┘  └───────────┘  └───────────┘             │            │
│  │                                                            │            │
│  └────────────────────────────────────────────────────────────┘            │
│                                   │                                        │
│                                   ▼                                        │
│  ┌──────────────────────── BUILD & PUSH ────────────────────┐            │
│  │  Docker Build → GHCR Push (if main branch)               │            │
│  └────────────────────────────────────────────────────────────┘            │
│                                   │                                        │
│                                   ▼                                        │
│  ┌──────────────────────── DEPLOY (Optional) ───────────────┐            │
│  │  Staging → Production (manual approval)                   │            │
│  └────────────────────────────────────────────────────────────┘            │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Pipeline Stages Detail

### 3.1 Detect Changes (paths-filter)

```yaml
- uses: dorny/paths-filter@v3
  id: changes
  with:
    filters: |
      backend:
        - 'backend/**'
      frontend:
        - 'frontend/**'
      go_engine:
        - 'go_engine/**'
      rust_engine:
        - 'rust_engine/**'
      deployment:
        - 'deployment/**'
```

### 3.2 Backend Quality Gate

| Step | Tool | Criteria |
|------|------|----------|
| **Lint** | Ruff | Zero errors |
| **Format** | Ruff format | Consistent |
| **Type Check** | Mypy (strict) | Zero errors |
| **Unit Tests** | Pytest | All pass |
| **Integration Tests** | Pytest + AsyncClient | All pass |
| **Coverage** | Coverage.py | > 80% |

```yaml
backend-quality:
  runs-on: ubuntu-latest
  steps:
    - uses: astral-sh/setup-uv@v6
    
    - name: Install dependencies
      run: uv sync --frozen
    
    - name: Lint
      run: uv run ruff check backend/
    
    - name: Type Check
      run: uv run mypy backend/app --strict
    
    - name: Test
      run: |
        uv run pytest backend/tests/ \
          --cov=app \
          --cov-report=xml \
          --cov-fail-under=80
```

### 3.3 Frontend Quality Gate

| Step | Tool | Criteria |
|------|------|----------|
| **Lint** | ESLint | Zero errors |
| **Type Check** | TypeScript | Zero errors |
| **Unit Tests** | Vitest | All pass |
| **E2E Tests** | Playwright | All pass |
| **Build** | Vite | Successful |

```yaml
frontend-build:
  runs-on: ubuntu-latest
  steps:
    - uses: pnpm/action-setup@v4
    
    - name: Install dependencies
      run: pnpm install --frozen-lockfile
    
    - name: Lint
      run: pnpm lint
    
    - name: Type Check
      run: pnpm type-check
    
    - name: Test
      run: pnpm test
    
    - name: Build
      run: pnpm build
```

### 3.4 Go Engine Quality Gate

| Step | Tool | Criteria |
|------|------|----------|
| **Build** | go build | Successful |
| **Test** | go test | All pass (69+ tests) |
| **Lint** | golangci-lint | Zero errors |
| **Vet** | go vet | Zero issues |

```yaml
go-engine:
  runs-on: ubuntu-latest
  steps:
    - uses: actions/setup-go@v5
      with:
        go-version: '1.25'
    
    - name: Build
      run: go build -v ./...
    
    - name: Test
      run: go test -v -race -coverprofile=coverage.out ./...
    
    - name: Lint
      uses: golangci/golangci-lint-action@v6
```

### 3.5 Rust Engine Quality Gate

| Step | Tool | Criteria |
|------|------|----------|
| **Build** | cargo build | Successful |
| **Test** | cargo test | All pass (54+ tests) |
| **Lint** | Clippy | Zero warnings |
| **Format** | rustfmt | Consistent |

```yaml
rust-engine:
  runs-on: ubuntu-latest
  steps:
    - uses: dtolnay/rust-toolchain@stable
      with:
        components: clippy, rustfmt
    
    - name: Build
      run: cargo build --release
    
    - name: Test
      run: cargo test --all-features
    
    - name: Clippy
      run: cargo clippy -- -D warnings
    
    - name: Format Check
      run: cargo fmt --check
```

---

## 4. Security Scanning

### 4.1 SAST (Static Analysis) - Semgrep

| Rule Pack | Purpose |
|-----------|---------|
| `p/owasp-top-ten` | OWASP Top 10 |
| `p/python` | Python patterns |
| `p/security-audit` | General security |
| `p/sql-injection` | SQL injection |
| `p/xss` | Cross-site scripting |
| `p/jwt` | JWT vulnerabilities |
| `p/secrets` | Hardcoded secrets |

**Severity Blocking**:
- `ERROR` → **Block pipeline**
- `WARNING` → Log, continue
- `INFO` → Log, continue

**Exclusions** (`.semgrepignore`):
```
**/tests/**
**/migrations/**
**/node_modules/**
**/vendor/**
```

### 4.2 DAST (Dynamic Analysis) - OWASP ZAP

| Phase | Description |
|-------|-------------|
| **1. Setup** | Start backend in test mode |
| **2. Health** | Verify API is ready |
| **3. Spider** | Discover URLs (~300+) |
| **4. Active Scan** | Test for vulnerabilities |
| **5. Report** | Generate SARIF report |

```yaml
dast-scan:
  runs-on: ubuntu-latest
  services:
    backend:
      image: backend:test
      ports:
        - 8000:8000
  steps:
    - name: Start ZAP
      run: docker run -d --name zap -p 8080:8080 zaproxy/zap-stable
    
    - name: Import OpenAPI
      run: |
        zap-cli openapi \
          http://localhost:8000/openapi.json
    
    - name: Spider
      run: zap-cli spider http://localhost:8000
    
    - name: Active Scan
      run: zap-cli active-scan http://localhost:8000
    
    - name: Report
      run: zap-cli report -f sarif -o zap-report.sarif
```

### 4.3 Container Scanning - Trivy

| Check | Target |
|-------|--------|
| **OS Packages** | CVE database |
| **Application Dependencies** | pip, pnpm, cargo |
| **Misconfigurations** | Dockerfile best practices |
| **Secrets** | Hardcoded credentials |

```yaml
trivy-scan:
  runs-on: ubuntu-latest
  steps:
    - name: Scan Backend Image
      uses: aquasecurity/trivy-action@master
      with:
        image-ref: 'ghcr.io/org/cniap-backend:${{ github.sha }}'
        format: 'sarif'
        exit-code: '1'
        severity: 'CRITICAL,HIGH'
```

---

## 5. Build & Push

### 5.1 Docker Build Matrix

| Image | Registry | Tag Strategy |
|-------|----------|--------------|
| `cniap-frontend` | GHCR | `sha`, `latest`, `vX.X.X` |
| `cniap-backend` | GHCR | `sha`, `latest`, `vX.X.X` |
| `cniap-go-engine` | GHCR | `sha`, `latest`, `vX.X.X` |
| `cniap-rust-engine` | GHCR | `sha`, `latest`, `vX.X.X` |

### 5.2 Build Configuration

```yaml
build-push:
  runs-on: ubuntu-latest
  strategy:
    matrix:
      include:
        - context: ./backend
          image: cniap-backend
        - context: ./frontend
          image: cniap-frontend
        - context: ./go_engine
          image: cniap-go-engine
        - context: ./rust_engine
          image: cniap-rust-engine
  steps:
    - uses: docker/login-action@v3
      with:
        registry: ghcr.io
        username: ${{ github.actor }}
        password: ${{ secrets.GITHUB_TOKEN }}
    
    - uses: docker/build-push-action@v5
      with:
        context: ${{ matrix.context }}
        push: true
        tags: |
          ghcr.io/${{ github.repository }}/${{ matrix.image }}:${{ github.sha }}
          ghcr.io/${{ github.repository }}/${{ matrix.image }}:latest
        cache-from: type=gha
        cache-to: type=gha,mode=max
```

---

## 6. Deployment

### 6.1 Environment Strategy

| Branch | Environment | Deployment |
|--------|-------------|------------|
| `develop` | Development | Auto |
| `staging` | Staging | Auto |
| `main` | Production | Manual approval |

### 6.2 Deployment Flow

```yaml
deploy-staging:
  needs: [build-push, security-scan]
  environment: staging
  runs-on: ubuntu-latest
  steps:
    - name: Deploy to Staging
      run: |
        ssh staging-server "
          cd /opt/cniap &&
          docker compose pull &&
          docker compose up -d
        "

deploy-production:
  needs: [deploy-staging]
  environment: production
  runs-on: ubuntu-latest
  steps:
    - name: Deploy to Production
      run: |
        ssh production-server "
          cd /opt/cniap &&
          ./scripts/backup_db.sh &&
          docker compose pull &&
          docker compose up -d --no-deps backend frontend
        "
```

---

## 7. Workflow Dispatch (Manual)

### 7.1 Available Inputs

| Input | Type | Description |
|-------|------|-------------|
| `skip_dast` | boolean | Skip DAST scan (faster) |
| `force_build` | boolean | Build even without changes |
| `environment` | choice | Target environment |

```yaml
on:
  workflow_dispatch:
    inputs:
      skip_dast:
        description: 'Skip DAST scan'
        type: boolean
        default: false
      force_build:
        description: 'Force build all components'
        type: boolean
        default: false
      environment:
        description: 'Target environment'
        type: choice
        options:
          - development
          - staging
          - production
```

---

## 8. Caching Strategy

### 8.1 Cache Configuration

| Package Manager | Cache Key | Restore Key |
|-----------------|-----------|-------------|
| **UV (Python)** | `uv-${{ hashFiles('backend/pyproject.toml') }}` | `uv-` |
| **pnpm** | `pnpm-${{ hashFiles('frontend/pnpm-lock.yaml') }}` | `pnpm-` |
| **Go** | `go-${{ hashFiles('go_engine/go.sum') }}` | `go-` |
| **Cargo** | `cargo-${{ hashFiles('rust_engine/Cargo.lock') }}` | `cargo-` |

### 8.2 Docker Layer Caching

```yaml
- uses: docker/build-push-action@v5
  with:
    cache-from: type=gha
    cache-to: type=gha,mode=max
```

---

## 9. Notifications

### 9.1 Slack Integration

```yaml
- name: Notify Slack
  if: failure()
  uses: slackapi/slack-github-action@v1
  with:
    payload: |
      {
        "text": "❌ CI Failed: ${{ github.workflow }}",
        "blocks": [
          {
            "type": "section",
            "text": {
              "type": "mrkdwn",
              "text": "*Workflow*: ${{ github.workflow }}\n*Branch*: ${{ github.ref_name }}\n*Commit*: ${{ github.sha }}"
            }
          }
        ]
      }
  env:
    SLACK_WEBHOOK_URL: ${{ secrets.SLACK_WEBHOOK }}
```

---

## 10. Quality Reports

### 10.1 Generated Artifacts

| Report | Format | Upload |
|--------|--------|--------|
| Test Coverage | XML (Cobertura) | Codecov |
| SAST Results | SARIF | GitHub Security |
| DAST Results | SARIF | GitHub Security |
| Trivy Results | SARIF | GitHub Security |
| Test Results | JUnit XML | GitHub Actions |

### 10.2 Security Dashboard

All SARIF reports are uploaded to GitHub Security tab for centralized vulnerability management.

```yaml
- name: Upload SARIF
  uses: github/codeql-action/upload-sarif@v3
  with:
    sarif_file: semgrep-results.sarif
    category: semgrep
```

---

## 11. Key Files

| File | Purpose |
|------|---------|
| `.github/workflows/ci-cd.yml` | Main pipeline definition |
| `.semgrepignore` | SAST exclusions |
| `backend/pyproject.toml` | Python config |
| `frontend/package.json` | Node.js config |
| `go_engine/go.mod` | Go modules |
| `rust_engine/Cargo.toml` | Rust config |

---

## 12. Recent Updates

### 17 Januari 2026 (v0.9)

- ✅ Added paths-filter for smart change detection
- ✅ Added workflow_dispatch inputs (skip_dast, force_build)
- ✅ Added UV cache for Python (faster installs)
- ✅ Updated conditional job execution
- ✅ Fixed build-push to handle skipped jobs
- ✅ Updated security summary format

### Previous Updates

- **Desember 2026**: Added Semgrep severity-based blocking
- **November 2026**: Integrated OWASP ZAP DAST
- **Oktober 2026**: Added Trivy container scanning

---

**Document Version**: 2.2.0  
**Last Updated**: 17 Januari 2026
