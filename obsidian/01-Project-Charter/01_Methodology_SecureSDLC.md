# Methodology & Secure SDLC
## CNIAP Enterprise Development Framework

> **Version**: 2.2.0  
> **Last Updated**: 17 Januari 2026  
> **Standard**: OWASP SAMM v2, NIST 800-218 (SSDF)

---

## 1. Overview

CNIAP menggunakan **Hybrid Agile Framework** yang dirancang untuk kecepatan pengembangan tanpa mengorbankan keamanan. Framework ini menggabungkan:

- **Personal Kanban**: Task management dengan WIP limits
- **Trunk-Based Development**: Simplified Git workflow
- **Secure SDLC**: Security di setiap fase pengembangan

---

## 2. Methodology: Hybrid Agile

### 2.1 Personal Kanban Board

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         CNIAP KANBAN BOARD                               │
├─────────────┬─────────────┬─────────────┬─────────────┬─────────────────┤
│  📋 BACKLOG │  📌 TO DO   │ 🔨 PROGRESS │  🔍 REVIEW  │   ✅ DONE       │
│   (∞)       │   (5)       │   (2)       │   (3)       │    (∞)          │
├─────────────┼─────────────┼─────────────┼─────────────┼─────────────────┤
│             │             │             │             │                 │
│  ○ Future   │  ● High     │  ● Active   │  ● Testing  │  ● Released     │
│    ideas    │    priority │    work     │    & PR     │    features     │
│             │             │             │             │                 │
│  ○ Research │  ● Ready    │  ● Focus    │  ● Code     │  ● Deployed     │
│    topics   │    to start │    item     │    review   │    changes      │
│             │             │             │             │                 │
└─────────────┴─────────────┴─────────────┴─────────────┴─────────────────┘
```

### 2.2 Kanban Rules

| Column | Description | WIP Limit | Rationale |
|--------|-------------|-----------|-----------|
| **Backlog** | Ideas, future features | ∞ | Collection point |
| **To Do** | High priority, ready to start | 5 | Manageable queue |
| **In Progress** | Currently being worked on | **2** | Prevent context switching |
| **Review/Test** | PR review, QA testing | 3 | Quality gate |
| **Done** | Released to production | ∞ | Completed work |

### 2.3 WIP (Work In Progress) Limits

```
┌─────────────────────────────────────────────────────────────┐
│                    WIP LIMIT RATIONALE                       │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  Context Switching Cost:                                     │
│  ┌────────────────────────────────────────┐                 │
│  │  1 Task  : 100% efficiency             │                 │
│  │  2 Tasks : 80% efficiency (10% loss)   │                 │
│  │  3 Tasks : 60% efficiency (20% loss)   │                 │
│  │  4 Tasks : 40% efficiency (30% loss)   │                 │
│  │  5+ Tasks: <20% efficiency             │                 │
│  └────────────────────────────────────────┘                 │
│                                                              │
│  Maximum 2 tasks in "In Progress" = Optimal Focus           │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

---

## 3. Git Workflow: Trunk-Based Development

### 3.1 Branch Strategy

```
main (production)
  │
  ├── feature/auth-mfa ─────────── PR #42 ─────┐
  │                                             │
  ├── feature/billing-voucher ─── PR #43 ──────┤
  │                                             │
  ├── fix/radius-timeout ──────── PR #44 ──────┤
  │                                             ▼
  └─────────────────────────────────────── main (updated)
```

### 3.2 Branch Naming Convention

| Type | Pattern | Example |
|------|---------|---------|
| **Feature** | `feature/{domain}-{description}` | `feature/auth-mfa-setup` |
| **Fix** | `fix/{domain}-{description}` | `fix/radius-connection-timeout` |
| **Hotfix** | `hotfix/{issue-number}` | `hotfix/CVE-2026-1234` |
| **Release** | `release/v{version}` | `release/v2.3.0` |

### 3.3 Comparison with GitFlow

| Aspect | Trunk-Based | GitFlow |
|--------|-------------|---------|
| **Main Branch** | `main` always deployable | `develop` as staging |
| **Feature Branch** | < 48 hours | Can be weeks |
| **Release Branch** | ❌ Not needed | ✅ Required |
| **Complexity** | 🟢 Low | 🔴 High |
| **CI/CD Integration** | 🟢 Excellent | 🟡 Moderate |

### 3.4 Development Flow

```bash
# 1. Create feature branch
git checkout -b feature/auth-mfa

# 2. Make atomic commits
git commit -m "feat(auth): add MFA setup endpoint"
git commit -m "feat(auth): implement TOTP verification"
git commit -m "test(auth): add MFA integration tests"

# 3. Push and create PR
git push origin feature/auth-mfa

# 4. CI/CD runs automatically
# - Lint ✅
# - Test ✅  
# - Security ✅

# 5. Squash & Merge after review
```

---

## 4. Secure SDLC Framework

### 4.1 Overview

Security bukan fitur tambahan—ini adalah **fondasi di setiap fase**.

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        SECURE SDLC LIFECYCLE                             │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│   ┌─────────────┐    ┌─────────────┐    ┌─────────────┐                │
│   │  1. PLAN    │───>│  2. DESIGN  │───>│  3. DEVELOP │                │
│   │             │    │             │    │             │                │
│   │ • Threat    │    │ • Secure    │    │   Coding    │                │
│   │   Modeling  │    │   Arch      │    │ • Dep       │                │
│   │ • Risk      │    │ • Zero      │    │   Mgmt      │                │
│   │   Analysis  │    │   Trust     │    │             │                │
│   └─────────────┘    └─────────────┘    └──────┬──────┘                │
│                                                 │                        │
│                                                 ▼                        │
│   ┌─────────────┐    ┌─────────────┐    ┌─────────────┐                │
│   │  5. OPERATE │<───│  4. VERIFY  │<───│             │                │
│   │             │    │             │    │             │                │
│   │ • Incident  │    │ • SAST      │    │             │                │
│   │   Response  │    │ • DAST      │    │             │                │
│   │ • Patching  │    │ • SCA       │    │             │                │
│   │ • Logging   │    │ • Pentest   │    │             │                │
│   └─────────────┘    └─────────────┘    └─────────────┘                │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

### 4.2 Standard Alignment

| SDLC Phase | OWASP SAMM | NIST SSDF | Key Activities |
|------------|------------|-----------|----------------|
| **1. Planning** | Governance, Threat Assessment | PO.1 (Define Policies) | Threat Modeling, Risk Analysis |
| **2. Design** | Secure Architecture | PS.1 (Protect Software) | Zero Trust, Security Review |
| **3. Development** | Secure Build | PW.1-6 (Produce Secure) | Secure Coding, Dependency Mgmt |
| **4. Verification** | Security Testing | RV.1 (Identify Vulns) | SAST, DAST, Code Review |
| **5. Operations** | Operational Mgmt | RV.3 (Analyze Vulns) | Incident Response, Monitoring |

---

## 5. Phase 1: Planning (Threat Modeling)

### 5.1 STRIDE Analysis

**S**poofing, **T**ampering, **R**epudiation, **I**nformation Disclosure, **D**enial of Service, **E**levation of Privilege

| Asset | Threat (STRIDE) | Impact | Mitigation |
|-------|-----------------|--------|------------|
| **User Credentials** | Spoofing, Info Disclosure | Account takeover | Argon2id hashing, MFA |
| **Network Devices** | Tampering, Elevation | Network compromise | SSH keys, IP whitelist |
| **Database** | Info Disclosure | Data breach | ORM, parameterized queries |
| **API Endpoints** | DoS | Service unavailable | Rate limiting, eBPF/XDP |
| **JWT Tokens** | Tampering, Spoofing | Session hijack | RS256 signing, short expiry |
| **Traffic Data** | Info Disclosure | Privacy violation | TLS 1.3, encryption at rest |

### 5.2 Risk Assessment Matrix

```
┌─────────────────────────────────────────────────────────────┐
│                    RISK MATRIX (5x5)                         │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  LIKELIHOOD ↑                                                │
│       │                                                      │
│   5   │  5   10   15  [20] [25]                             │
│       │                 ▲                                    │
│   4   │  4    8  [12] [16] [20]                             │
│       │           ▲                                          │
│   3   │  3    6   9  [12] [15]                              │
│       │                                                      │
│   2   │  2    4   6    8  [10]                              │
│       │                                                      │
│   1   │  1    2   3    4    5                               │
│       └──────────────────────────────→ IMPACT               │
│           1    2   3    4    5                               │
│                                                              │
│  Legend: [ ] = Requires immediate mitigation                │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

---

## 6. Phase 2: Design (Secure Architecture)

### 6.1 Zero Trust Principles

```
┌─────────────────────────────────────────────────────────────┐
│                    ZERO TRUST PILLARS                        │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  ┌───────────────────────────────────────────────────────┐  │
│  │                 NEVER TRUST, ALWAYS VERIFY             │  │
│  └───────────────────────────────────────────────────────┘  │
│                                                              │
│  1. VERIFY EXPLICITLY                                        │
│     • Authenticate every request                            │
│     • Validate all inputs (Pydantic strict)                 │
│     • Check permissions per-operation                       │
│                                                              │
│  2. LEAST PRIVILEGE ACCESS                                   │
│     • RBAC with 5 levels                                    │
│     • Scope-based API permissions                           │
│     • Time-limited tokens (15min access, 7d refresh)        │
│                                                              │
│  3. ASSUME BREACH                                            │
│     • Segment network (containers)                          │
│     • Encrypt all traffic (mTLS)                            │
│     • Comprehensive audit logging                           │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

### 6.2 Security Architecture Decisions

| Decision | Rationale | Alternative Considered |
|----------|-----------|------------------------|
| **Argon2id** | Memory-hard, OWASP recommended | bcrypt (less secure) |
| **JWT RS256** | Asymmetric, verifiable | HS256 (shared secret) |
| **TLS 1.3** | Latest, fastest, most secure | TLS 1.2 |
| **eBPF/XDP** | Kernel-level DDoS protection | Userspace filtering |
| **Pydantic v2** | Strict validation, fast | Manual validation |

---

## 7. Phase 3: Development (Secure Coding)

### 7.1 Clean Code Principles

| Principle | Description | Example |
|-----------|-------------|---------|
| **SRP** | Single Responsibility | One service per domain |
| **DRY** | Don't Repeat Yourself | Shared utilities in `/core` |
| **KISS** | Keep It Simple | Avoid over-engineering |
| **YAGNI** | You Aren't Gonna Need It | Build only what's needed |

### 7.2 Secure Coding Guidelines

```python
# ❌ BAD: SQL Injection vulnerable
query = f"SELECT * FROM users WHERE id = {user_id}"

# ✅ GOOD: Parameterized query
stmt = select(User).where(User.id == user_id)

# ❌ BAD: Hardcoded secret
SECRET_KEY = "my-secret-key-123"

# ✅ GOOD: Environment variable
SECRET_KEY = settings.SECRET_KEY  # From Pydantic Settings

# ❌ BAD: Unvalidated input
def create_user(data: dict):
    return User(**data)

# ✅ GOOD: Pydantic validation
def create_user(data: UserCreate):  # Pydantic model
    return User(**data.model_dump())
```

### 7.3 Dependency Management

| Tool | Purpose | Command |
|------|---------|---------|
| **UV** | Python dependency management | `uv sync --frozen` |
| **pnpm** | Node.js dependency management | `pnpm install --frozen-lockfile` |
| **Cargo** | Rust dependency management | `cargo build --locked` |
| **Go Modules** | Go dependency management | `go mod verify` |

---

## 8. Phase 4: Verification (Security Testing)

### 8.1 Testing Pyramid

```
                    ┌─────────────────┐
                    │     E2E Tests   │  ← Playwright (10%)
                    │    (Slow, UI)   │
                ┌───┴─────────────────┴───┐
                │   Integration Tests     │  ← Pytest (30%)
                │   (API, Database)       │
            ┌───┴─────────────────────────┴───┐
            │         Unit Tests              │  ← Pytest, Vitest (60%)
            │    (Fast, Isolated)             │
            └─────────────────────────────────┘
```

### 8.2 Security Testing Tools

| Tool | Type | Purpose | CI Stage |
|------|------|---------|----------|
| **Ruff** | Lint | Python code quality | Stage 1 |
| **Mypy** | SAST | Type checking | Stage 1 |
| **Semgrep** | SAST | Security patterns | Stage 2 |
| **Trivy** | SCA | Container vulnerabilities | Stage 2 |
| **OWASP ZAP** | DAST | Runtime vulnerabilities | Stage 2 |
| **TruffleHog** | Secret | Detect hardcoded secrets | Stage 2 |

### 8.3 Coverage Requirements

| Component | Minimum Coverage | Current |
|-----------|------------------|---------|
| **Backend** | 80% | 85%+ |
| **Frontend** | 70% | 75%+ |
| **Go Engine** | 75% | 80%+ |
| **Rust Engine** | 75% | 80%+ |

---

## 9. Phase 5: Operations (Security Operations)

### 9.1 Incident Response Plan

```
┌─────────────────────────────────────────────────────────────┐
│                 INCIDENT RESPONSE FLOW                       │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  1. DETECTION                                                │
│     │                                                        │
│     ▼                                                        │
│  2. TRIAGE ──────────────────────────────────────────────┐  │
│     │                                                    │  │
│     ├─── Low Risk ──────────────> Log & Monitor         │  │
│     │                                                    │  │
│     ├─── Medium Risk ───────────> Investigate (4 hrs)   │  │
│     │                                                    │  │
│     └─── High/Critical ─────────> Immediate Response    │  │
│                                        │                 │  │
│                                        ▼                 │  │
│  3. CONTAINMENT                                          │  │
│     │                                                    │  │
│     ▼                                                    │  │
│  4. ERADICATION                                          │  │
│     │                                                    │  │
│     ▼                                                    │  │
│  5. RECOVERY                                             │  │
│     │                                                    │  │
│     ▼                                                    │  │
│  6. POST-MORTEM (Lessons Learned)                        │  │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

### 9.2 Monitoring & Alerting

| Metric | Threshold | Alert Level |
|--------|-----------|-------------|
| **Response Time p99** | > 2s | Warning |
| **Error Rate** | > 1% | Critical |
| **CPU Usage** | > 90% | Warning |
| **Memory Usage** | > 85% | Warning |
| **Failed Logins** | > 10/min | Critical |
| **DDoS Detection** | Pattern match | Critical |

---

## 10. Documentation Standards

### 10.1 Code Documentation

```python
def create_user(
    self,
    data: UserCreate,
    session: AsyncSession
) -> User:
    """Create a new user with secure password hashing.
    
    Args:
        data: Validated user creation data
        session: Database session
        
    Returns:
        User: Created user instance
        
    Raises:
        DuplicateEmailError: If email already exists
        ValidationError: If data validation fails
        
    Security:
        - Password hashed with Argon2id
        - Email validated against HaveIBeenPwned
        - Audit log created
        
    Example:
        >>> user = await service.create_user(data, session)
        >>> print(user.id)
        UUID('...')
    """
```

### 10.2 API Documentation

All endpoints documented with:
- **Swagger UI**: `/docs`
- **ReDoc**: `/redoc`
- **OpenAPI**: `/openapi.json`

---

## 11. Quality Gates

### 11.1 PR Requirements

| Check | Required | Tool |
|-------|----------|------|
| **Lint Pass** | ✅ | Ruff, ESLint |
-| **Type Check Pass** | ✅ | Mypy, TypeScript |
-| **All Tests Pass** | ✅ | Pytest, Vitest |
| **Coverage ≥ 80%** | ✅ | Coverage.py |
-| **No Security Issues** | ✅ | Semgrep, Trivy |
| **Code Review Approved** | ✅ | GitHub PR |

### 11.2 Deployment Checklist

- [ ] All CI checks pass
- [ ] Database migration tested
- [ ] Rollback plan documented
- [ ] Monitoring alerts configured
- [ ] Documentation updated
- [ ] CHANGELOG updated

---

**Document Version**: 2.2.0  
**Last Updated**: 17 Januari 2026  
**Standard Compliance**: OWASP SAMM v2, NIST 800-218 (SSDF)