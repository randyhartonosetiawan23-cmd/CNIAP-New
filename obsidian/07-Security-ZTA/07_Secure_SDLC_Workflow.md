# Secure SDLC Workflow

This diagram illustrates how security is integrated into every phase of the development lifecycle, ensuring "Security by Design".

```mermaid
graph LR
    subgraph Plan [Planning]
        Req[Requirements] --> Threat[Threat Modeling]
    end

    subgraph Code [Development]
        Design --> Dev[Coding]
        Dev --> PreCommit[Pre-Commit Hooks]
        PreCommit --> secret[Secret Scanning]
        PreCommit --> Lint[Linting]
    end

    subgraph Build [CI/CD Pipeline]
        Commit --> SAST[SAST (Bandit/Sonar)]
        SAST --> DepCheck[Dependency Audit]
        DepCheck --> Test[Unit Tests]
        Test --> BuildImg[Docker Build]
    end

    subgraph Deploy [Deployment]
        BuildImg --> DAST[DAST (OWASP ZAP)]
        DAST --> Prod[Production Deploy]
    end

    subgraph Monitor [Operations]
        Prod --> Logs[SIEM / Logging]
        Logs --> Alert[Incident Response]
    end

    %% Flow
    Threat --> Design
    Lint --> Commit
```

## Checkpoints
1.  **Pre-Commit**: Prevents secrets (API Keys) from entering Git (`trufflehog` / `detect-secrets`).
2.  **SAST (Static Application Security Testing)**: Scans Python/Rust code for known vulnerabilities (`bandit`, `cargo audit`).
3.  **Dependency Check**: Ensures no libraries with CVEs are used (`pnpm audit`, `pip-audit`).
4.  **DAST (Dynamic Analysis)**: Scans running application for XSS, SQLi (`OWASP ZAP` - Optional/Scheduled).
