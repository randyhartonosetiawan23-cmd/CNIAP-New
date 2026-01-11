# Security Policy

## Supported Versions

| Version | Supported          |
| ------- | ------------------ |
| 2.x     | :white_check_mark: |
| 1.x     | :x:                |

## Reporting a Vulnerability

Please report security vulnerabilities to: **security@campus-nms.local**

Do NOT open public issues for security vulnerabilities.

---

## Vulnerability Management Policy

### Severity Classification

| Severity | CVSS Score | Response Time | Release Block |
|----------|------------|---------------|---------------|
| 🔴 **CRITICAL** | 9.0 - 10.0 | < 24 hours | **YES** - Must fix before any release |
| 🟠 **HIGH** | 7.0 - 8.9 | < 72 hours | **YES** - Must fix before production release |
| 🟡 **MEDIUM** | 4.0 - 6.9 | < 7 days | NO - Track in issue, fix in next sprint |
| 🟢 **LOW** | 0.1 - 3.9 | < 30 days | NO - Add to backlog |

### CI/CD Security Scanning Policy

> **Important**: CI pipeline security scans are **informational**, not blocking.
> This allows development velocity while maintaining security awareness.

#### What Each Scanner Does

| Scanner | Type | Blocks Build | Purpose |
|---------|------|--------------|---------|
| **Ruff (S rules)** | SAST (Light) | ✅ Yes | Basic security patterns (hardcoded secrets, SQL patterns) |
| **Bandit** | SAST (Light) | ❌ No | Python-specific security issues |
| **Semgrep** | SAST (Deep) | ❌ No | OWASP rules, taint analysis, framework-aware |
| **pip-audit** | SCA | ❌ No | Python dependency CVEs |
| **cargo-audit** | SCA | ❌ No | Rust dependency CVEs |
| **govulncheck** | SCA | ❌ No | Go dependency CVEs |
| **pnpm audit** | SCA | ❌ No | Node.js dependency CVEs |
| **TruffleHog** | Secrets | ❌ No | Leaked credentials in git history |
| **Trivy** | IaC | ✅ Yes | Dockerfile/K8s misconfigurations |
| **OWASP ZAP** | DAST | ❌ No | Runtime API vulnerabilities |

### Pre-Release Checklist

Before tagging a release for production, the following MUST be verified:

- [ ] **No CRITICAL vulnerabilities** in any SCA scan
- [ ] **No HIGH vulnerabilities** in SCA scans older than 72 hours
- [ ] **All Semgrep CRITICAL findings** reviewed and addressed
- [ ] **DAST scan completed** (timeout accepted, but must run)
- [ ] **Secret scan clean** (no verified secrets)

### Dependency Update Policy

| Dependency Type | Update Frequency | Review Required |
|-----------------|------------------|-----------------|
| Security patches | Immediate | No |
| Minor versions | Weekly | No |
| Major versions | Monthly | Yes - Test compatibility |
| Framework updates | Quarterly | Yes - Full regression |

---

## Security Architecture

See full documentation in:
- [Security Architecture](obsidian/X-Documentation/07-Security/01_Security_Architecture.md)
- [STRIDE Threat Model](obsidian/X-Documentation/07-Security/02_Threat_Model_STRIDE.md)
- [ASVS Compliance](obsidian/X-Documentation/07-Security/03_ASVS_5.0.0_Compliance.md)

---

## Contact

- **Security Team**: security@campus-nms.local
- **Maintainer**: Randy Hartono Setiawan
