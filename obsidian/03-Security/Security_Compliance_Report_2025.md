# Secure SDLC & Hardening Compliance Report

This report documents how the implemented changes align with **OWASP Top 10**, **OWASP ASVS**, **Zero Trust Architecture**, and modern **Secure SDLC** practices.

## 1. Zero Trust Architecture (NIST SP 800-207)

**Principle: Never Trust, Always Verify.**

| Implementation               | Description                                                                                  | Benefit                                                                          |
| :--------------------------- | :------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------- |
| **Least Privilege (Docker)** | `user: 1001` (Non-Root) enforced in Prod. `cap_drop: [ALL]` removes kernel privileges.       | Prevents container breakout and privilege escalation (Attack Surface Reduction). |
| **Immutable Infrastructure** | `read_only: true` filesystem in Prod containers.                                             | Prevents malware persistence and unauthorized file modification at runtime.      |
| **Network Segmentation**     | Database & Redis ports are commented out in `docker-compose.prod.yml` (Not exposed to Host). | Services are only accessible within the `nms_network_prod` bridge network.       |
| **Identity Propagation**     | `TrustedHostMiddleware` and `SecurityHeaders` enforce strict origin checks.                  | Prevents Host Header Injection and enforces traffic legitimacy.                  |

## 2. OWASP Top 10 (2021) Mitigation

| Category                           | Mitigation Implemented                                                                                                                                                    |
| :--------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **A01: Broken Access Control**     | **Hardened Docker**: `no-new-privileges:true` prevents escalation. **Zero Trust**: Internal DB/Redis ports closed.                                                        |
| **A02: Cryptographic Failures**    | **HSTS**: Enabled via `SecurityHeadersMiddleware`. **Dependencies**: `passlib[argon2]` for strong hashing. **Audit**: `pip-audit` checks for crypto libs vulnerabilities. |
| **A03: Injection**                 | **SQLModel/SQLAlchemy**: Parameterized queries by default. **Bandit**: Scans for raw SQL usage (`make audit`).                                                            |
| **A05: Security Misconfiguration** | **Hardened Compose**: `init: true` (Anti-Zombie), Resource Limits, Read-Only FS. **Pip-Audit**: Replaced `safety` to ensure vulnerability database is open and clean.     |
| **A06: Vulnerable Components**     | **SCA (Software Composition Analysis)**: `pip-audit` integrated into `Makefile`.                                                                                          |

## 3. Secure SDLC Pipeline

The `Makefile` has been upgraded to serve as a local CI pipeline runner:

```makefile
# Runs Static Analysis (Bandit), Dependency Check (pip-audit), and Tests
make security-check
```

1.  **SAST (Static Application Security Testing)**: `bandit` scans Python code for security flaws.
2.  **SCA (Software Composition Analysis)**: `pip-audit` scans dependencies for known CVEs.
3.  **Linting & Quality**: `ruff` and `mypy` ensure code quality and type safety (preventing bugs).
4.  **Testing**: `pytest` ensures logic correctness.

## 4. Modern Infrastructure Practices

- **Anti-Zombie**: `init: true` enabled on ALL services to ensure proper signal handling and process reaping.
- **Resource Guards**: CPU (`cpus: 1.0`) and Memory (`memory: 1G`) limits prevent Denial of Service (DoS) from a single runaway container.
- **Healthchecks**: Comprehensive healthchecks for `db`, `redis`, `rabbitmq`, and `app` ensure self-healing orchestration.

## Verification

To verify the security posture locally:

1.  **Run Audit**: `make audit`
2.  **Run Tests**: `make test`
3.  **Check Headers**: `curl -I http://localhost:8000/health` (Look for `Strict-Transport-Security`, `X-Frame-Options`).
