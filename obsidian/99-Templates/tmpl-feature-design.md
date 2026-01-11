---
type: feature-design
status: draft
tags: [feature, design]
---

# Feature: [Feature Name]

## 1. Context & Problem Statement
*Why do we need this? What problem does it solve?*

## 2. Functional Requirements
- [ ] User must be able to...
- [ ] System must validate...

## 3. User Flow (Activity Diagram)
```mermaid
flowchart TD
    Start --> Action
    Action --> End
```

## 4. Technical Implementation
- **API Endpoint**: `POST /api/v1/...`
- **Database Changes**:
    - Table: `example_table`
    - Column: `new_col`

## 5. Security Concerns (ASVS)
*Checklist from OWASP ASVS*
- [ ] Input Validation (V5)
- [ ] AuthZ Check (V4)

## 6. Acceptance Criteria
- [ ] Unit Tests pass
- [ ] E2E Test passes
