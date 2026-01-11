---
type: threat-model
target: [Component Name]
tags: [security, threat-model]
---

# Threat Model: [Component Name]

## 1. Asset & Entry Points
- **Assets**: User Data, Admin Credentials, etc.
- **Entry Points**: API Endpoint, Web Form, Network Port.

## 2. Data Flow Diagram (DFD)
```mermaid
flowchart TD
    Attacker -->|Entry| Component
    Component -->|Access| Database
```

## 3. STRIDE Analysis
| Threat | Category | Mitigation | Status |
|--------|----------|------------|--------|
| Attacker spoofs Admin ID | Spoofing | Enforce MFA & JWT Validation | 🔴 Open |
| SQL Injection in Search | Tampering | Use ORM Parameterization | ✅ Mitigated |
| ... | ... | ... | ... |

## 4. Residual Risk
*What risks remain even after mitigation?*
