# CI/CD Pipeline Configuration
## Enterprise DevOps Automation

<!-- 2026-07-20 / Update frontend references / Next.js replaced with Vite + React 19 SPA / Documentation consistency / none -->

> **Version**: 2.2.0  
> **Last Updated**: 20 Juli 2026  
> **Platform**: GitHub Actions  
> **Philosophy**: "Fail Fast, Secure Supply Chain"

---

## 1. Overview

Pipeline CI/CD CNIAP dirancang untuk:
- **Fail Fast**: Deteksi masalah sedini mungkin
- **Secure Supply Chain**: Validasi keamanan di setiap tahap
- **Zero Downtime**: Rolling deployment dengan health checks
- **Parallel Execution**: Maximize speed dengan parallel jobs

---

## 2. Pipeline Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        CI/CD PIPELINE v2.0                               │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  ┌─────────────────────────── TRIGGER ───────────────────────────────┐  │
│  │  Push (main, dev)  │  Pull Request  │  Schedule  │  Manual        │  │
│  └────────────────────────────────┬──────────────────────────────────┘  │
│                                   │                                      │
│                                   ▼                                      │
│  ┌─────────────────────────── DETECT ────────────────────────────────┐  │
│  │  paths-filter: Detect which components changed                     │  │
│  │  ├── backend/**    → Run backend jobs                             │  │
│  │  ├── frontend/**   → Run frontend jobs                            │  │
│  │  ├── go_engine/**  → Run Go jobs                                  │  │
│  │  └── rust_engine/** → Run Rust jobs                               │  │
│  └────────────────────────────────┬──────────────────────────────────┘  │
│                                   │                                      │
│       ┌───────────────────────────┼───────────────────────────┐         │
│       ▼                           ▼                           ▼         │
│  ┌─────────────┐           ┌─────────────┐           ┌─────────────┐   │
│  │   STAGE 1   │           │   STAGE 1   │           │   STAGE 1   │   │
│  │   Backend   │           │  Frontend   │           │   Engines   │   │
│  │   Quality   │           │   Quality   │           │   Quality   │   │
│  │             │           │             │           │             │   │
│  │ • Ruff Lint │           │ • ESLint    │           │ • go test   │   │
│  │ • Mypy      │           │ • TypeCheck │           │ • cargo test│   │
│  │ • Pytest    │           │ • Vitest    │           │ • clippy    │   │
│  │ • Coverage  │           │ • Playwright│           │ • go vet    │   │
│  └──────┬──────┘           └──────┬──────┘           └──────┬──────┘   │
│         │                         │                         │           │
│         └─────────────────────────┼─────────────────────────┘           │
│                                   │                                      │
│                                   ▼                                      │
│  ┌─────────────────────────── STAGE 2 ───────────────────────────────┐  │
│  │                        SECURITY AUDIT                              │  │
│  │                                                                    │  │
│  │  ┌───────────┐  ┌───────────┐  ┌───────────┐  ┌───────────┐      │  │
│  │  │   SAST    │  │    SCA    │  │   DAST    │  │  Secrets  │      │  │
│  │  │ (Semgrep) │  │ (Trivy)   │  │  (ZAP)    │  │(TruffleHog)│      │  │
│  │  └───────────┘  └───────────┘  └───────────┘  └───────────┘      │  │
│  │                                                                    │  │
│  └────────────────────────────────┬──────────────────────────────────┘  │
│                                   │                                      │
│                                   ▼                                      │
│  ┌─────────────────────────── STAGE 3 ───────────────────────────────┐  │
│  │                        BUILD & DEPLOY                              │  │
│  │                                                                    │  │
│  │  ┌───────────┐  ┌───────────┐  ┌───────────┐  ┌───────────┐      │  │
│  │  │  Docker   │  │   Push    │  │ Migration │  │  Rolling  │      │  │
│  │  │  Build    │──│  to GHCR  │──│   Check   │──│  Deploy   │      │  │
│  │  └───────────┘  └───────────┘  └───────────┘  └───────────┘      │  │
│  │                                                                    │  │
│  └───────────────────────────────────────────────────────────────────┘  │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Stage 1: Continuous Integration

### 3.1 Backend Quality Gate

| Job | Tool | Criteria | Timeout |
|-----|------|----------|---------|
| **Lint** | Ruff | Zero errors | 5 min |
| **Format** | Ruff format | Consistent | 2 min |
| **Type Check** | Mypy (strict) | Zero errors | 10 min |
| **Unit Tests** | Pytest | All pass | 15 min |
| **Integration** | Pytest + AsyncClient | All pass | 20 min |
| **Coverage** | Coverage.py | ≥ 80% | - |

```yaml
backend-quality:
  runs-on: ubuntu-latest
  steps:
    - uses: astral-sh/setup-uv@v6
      with:
        version: "latest"
    
    - name: Install dependencies
      run: uv sync --frozen
    
    - name: Lint
      run: uv run ruff check backend/
    
    - name: Type Check
      run: uv run mypy backend/app --strict
    
    - name: Test with Coverage
      run: |
        uv run pytest backend/tests/ \
          --cov=app \
          --cov-report=xml \
          --cov-fail-under=80
    
    - name: Upload Coverage
      uses: codecov/codecov-action@v4
```

### 3.2 Frontend Quality Gate

| Job | Tool | Criteria | Timeout |
|-----|------|----------|---------|
| **Lint** | ESLint | Zero errors | 5 min |
| **Type Check** | TypeScript | Zero errors | 5 min |
| **Unit Tests** | Vitest | All pass | 10 min |
| **E2E Tests** | Playwright | All pass | 15 min |
| **Build** | Vite | Successful | 5 min |

```yaml
frontend-build:
  runs-on: ubuntu-latest
  steps:
    - uses: pnpm/action-setup@v4
      with:
        version: 9
    
    - name: Install
      run: pnpm install --frozen-lockfile
    
    - name: Lint
      run: pnpm lint
    
    - name: Type Check
      run: pnpm exec tsc --noEmit
    
    - name: Unit Test
      run: pnpm test
    
    - name: Build
      run: pnpm build
    
    - name: E2E Tests
      run: pnpm exec playwright test
```

### 3.3 Go Engine Quality Gate

| Job | Tool | Criteria | Timeout |
|-----|------|----------|---------|
| **Build** | go build | Successful | 5 min |
| **Test** | go test | 69+ tests pass | 10 min |
| **Race Detection** | go test -race | No races | 15 min |
| **Lint** | golangci-lint | Zero errors | 5 min |
| **Vet** | go vet | Zero issues | 2 min |

```yaml
go-engine:
  runs-on: ubuntu-latest
  steps:
    - uses: actions/setup-go@v5
      with:
        go-version: '1.25'
    
    - name: Build
      run: go build -v ./...
    
    - name: Test with Race Detection
      run: go test -v -race -coverprofile=coverage.out ./...
    
    - name: Lint
      uses: golangci/golangci-lint-action@v6
```

### 3.4 Rust Engine Quality Gate

| Job | Tool | Criteria | Timeout |
|-----|------|----------|---------|
| **Build** | cargo build | Successful | 10 min |
| **Test** | cargo test | 54+ tests pass | 10 min |
| **Lint** | Clippy | Zero warnings | 5 min |
| **Format** | rustfmt | Consistent | 2 min |

```yaml
rust-engine:
  runs-on: ubuntu-latest
  steps:
    - uses: dtolnay/rust-toolchain@stable
      with:
        components: clippy, rustfmt
    
    - uses: Swatinem/rust-cache@v2
    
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

## 4. Stage 2: Security Audit

### 4.1 SAST - Semgrep

Static Application Security Testing untuk mendeteksi vulnerability di source code.

| Rule Pack | Target | Severity |
|-----------|--------|----------|
| `p/owasp-top-ten` | All | ERROR blocks |
| `p/python` | Backend | ERROR blocks |
| `p/javascript` | Frontend | WARNING logs |
| `p/typescript` | Frontend | WARNING logs |
| `p/rust` | Rust Engine | ERROR blocks |
| `p/golang` | Go Engine | ERROR blocks |
| `p/sql-injection` | All | ERROR blocks |
| `p/xss` | Frontend | ERROR blocks |
| `p/jwt` | Backend | ERROR blocks |
| `p/secrets` | All | ERROR blocks |

```yaml
semgrep:
  runs-on: ubuntu-latest
  steps:
    - uses: returntocorp/semgrep-action@v1
      with:
        config: >-
          p/owasp-top-ten
          p/python
          p/security-audit
          p/sql-injection
          p/xss
          p/jwt
          p/secrets
        severity: ERROR
        generateSarif: true
    
    - name: Upload SARIF
      uses: github/codeql-action/upload-sarif@v3
      with:
        sarif_file: semgrep.sarif
```

### 4.2 SCA - Trivy

Software Composition Analysis untuk mendeteksi vulnerability di dependencies.

| Target | Scan Type | Block On |
|--------|-----------|----------|
| **Filesystem** | Dependencies | CRITICAL, HIGH |
| **Docker Images** | OS + App packages | CRITICAL, HIGH |
| **IaC** | Misconfigurations | HIGH |

```yaml
trivy-scan:
  runs-on: ubuntu-latest
  steps:
    - name: Scan Filesystem
      uses: aquasecurity/trivy-action@master
      with:
        scan-type: 'fs'
        scan-ref: '.'
        exit-code: '1'
        severity: 'CRITICAL,HIGH'
    
    - name: Scan Docker Images
      uses: aquasecurity/trivy-action@master
      with:
        image-ref: 'ghcr.io/${{ github.repository }}/backend:${{ github.sha }}'
        format: 'sarif'
        output: 'trivy-results.sarif'
```

### 4.3 DAST - OWASP ZAP

Dynamic Application Security Testing untuk mendeteksi runtime vulnerabilities.

| Phase | Description | Timeout |
|-------|-------------|---------|
| **Spider** | URL discovery | 30 min |
| **Active Scan** | Attack simulation | 60 min |
| **Report** | SARIF generation | 5 min |

```yaml
zap-scan:
  runs-on: ubuntu-latest
  services:
    backend:
      image: backend:test
      ports:
        - 8000:8000
  steps:
    - name: ZAP Full Scan
      uses: zaproxy/action-full-scan@v0.10.0
      with:
        target: 'http://localhost:8000'
        rules_file_name: '.zap/rules.tsv'
        cmd_options: '-a -j -l WARN'
```

### 4.4 Secret Detection - TruffleHog

Scan git history untuk hardcoded secrets.

```yaml
secrets-scan:
  runs-on: ubuntu-latest
  steps:
    - name: TruffleHog Scan
      uses: trufflesecurity/trufflehog@main
      with:
        extra_args: --only-verified
```

---

## 5. Stage 3: Build & Deploy

### 5.1 Docker Build Strategy

Multi-stage build untuk security dan size optimization.

| Stage | Purpose | Output |
|-------|---------|--------|
| **Builder** | Compile & install deps | Build artifacts |
| **Runner** | Production runtime | Minimal image |

```dockerfile
# Backend Dockerfile (Multi-stage)
FROM python:3.13-slim-bookworm AS builder
WORKDIR /app
RUN pip install uv
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev

FROM python:3.13-slim-bookworm AS runner
WORKDIR /app
COPY --from=builder /app/.venv /app/.venv
COPY app/ ./app/
ENV PATH="/app/.venv/bin:$PATH"
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0"]
```

### 5.2 Image Tagging Strategy

| Tag Pattern | Example | Use Case |
|-------------|---------|----------|
| `sha-<commit>` | `sha-abc1234` | Immutable, rollback |
| `latest` | `latest` | Latest stable |
| `v<version>` | `v0.9` | Release |
| `<branch>` | `dev` | Branch builds |

```yaml
- name: Docker meta
  id: meta
  uses: docker/metadata-action@v5
  with:
    images: ghcr.io/${{ github.repository }}/backend
    tags: |
      type=sha,prefix=sha-
      type=ref,event=branch
      type=semver,pattern={{version}}
      type=raw,value=latest,enable=${{ github.ref == 'refs/heads/main' }}
```

### 5.3 Rolling Deployment

Zero-downtime deployment dengan health checks.

```yaml
deploy:
  runs-on: ubuntu-latest
  steps:
    - name: Deploy to Production
      run: |
        ssh production "
          cd /opt/cniap
          
          # Pull new images
          docker compose pull
          
          # Rolling update (one service at a time)
          docker compose up -d --no-deps backend
          sleep 30  # Wait for health check
          
          docker compose up -d --no-deps frontend
          sleep 30
          
          docker compose up -d --no-deps go-engine rust-engine
          
          # Cleanup
          docker image prune -f
        "
```

---

## 6. Caching Strategy

### 6.1 Dependency Caching

| Tool | Cache Key | Restore Key |
|------|-----------|-------------|
| **UV** | `uv-${{ hashFiles('backend/uv.lock') }}` | `uv-` |
| **pnpm** | `pnpm-${{ hashFiles('frontend/pnpm-lock.yaml') }}` | `pnpm-` |
| **Go** | `go-${{ hashFiles('go_engine/go.sum') }}` | `go-` |
| **Cargo** | `cargo-${{ hashFiles('rust_engine/Cargo.lock') }}` | `cargo-` |

### 6.2 Docker Layer Caching

```yaml
- uses: docker/build-push-action@v5
  with:
    cache-from: type=gha
    cache-to: type=gha,mode=max
```

---

## 7. Notifications

### 7.1 Failure Notifications

```yaml
- name: Slack Notification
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
              "text": "*Workflow*: ${{ github.workflow }}\n*Branch*: ${{ github.ref_name }}\n*Commit*: `${{ github.sha }}`"
            }
          }
        ]
      }
```

---

## 8. Manual Triggers

### 8.1 Workflow Dispatch Inputs

| Input | Type | Description |
|-------|------|-------------|
| `skip_dast` | boolean | Skip DAST scan (faster CI) |
| `force_build` | boolean | Force Docker build |
| `environment` | choice | Target environment |

```yaml
workflow_dispatch:
  inputs:
    skip_dast:
      description: 'Skip DAST scan'
      required: false
      default: false
      type: boolean
    force_build:
      description: 'Force Docker build'
      required: false
      default: false
      type: boolean
```

---

## 9. Failure Handling

### 9.1 CI Failure

| Failure Point | Impact | Action |
|---------------|--------|--------|
| **Lint** | PR blocked | Fix code style |
| **Type Check** | PR blocked | Fix type errors |
| **Tests** | PR blocked | Fix failing tests |
| **Security** | PR blocked | Fix vulnerabilities |

### 9.2 Deployment Failure

| Failure Point | Impact | Action |
|---------------|--------|--------|
| **Build** | No deploy | Fix Dockerfile |
| **Health Check** | Auto rollback | Check logs |
| **Migration** | Manual intervention | Revert migration |

---

## 10. Metrics & Reports

### 10.1 Generated Artifacts

| Artifact | Format | Upload To |
|----------|--------|-----------|
| **Coverage Report** | XML (Cobertura) | Codecov |
| **SAST Results** | SARIF | GitHub Security |
| **DAST Results** | SARIF | GitHub Security |
| **Trivy Results** | SARIF | GitHub Security |
| **Test Results** | JUnit XML | GitHub Actions |
| **SBOM** | CycloneDX JSON | GitHub Releases |

### 10.2 Pipeline Metrics

| Metric | Target | Current |
|--------|--------|---------|
| **Total Duration** | < 30 min | ~25 min |
| **Test Duration** | < 15 min | ~12 min |
| **Build Duration** | < 10 min | ~8 min |
| **Success Rate** | > 95% | 97% |

---

**Document Version**: 2.2.0  
**Last Updated**: 17 Januari 2026  
**Pipeline Version**: v2.0
