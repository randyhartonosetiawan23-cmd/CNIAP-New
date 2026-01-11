# The Modern Agile Stack with Secure SDLC

## 1. Philosophy
**"Move Fast and Break Nothing."**
We combine the speed of Agile with the rigor of Zero Trust Security.

## 2. The Stack

### A. Management: Personal Kanban
*   **Tool**: Obsidian Kanban Plugin / `task.md`.
*   **Flow**: `To Do` -> `In Progress` -> `Testing` -> `Done`.
*   **Rule**: Limit WIP (Work In Progress) to 2 tasks to maintain focus.

### B. Git Workflow: Trunk-Based (Modified)
*   **Main Branch**: Always deployable.
*   **Feature Branches**: Short-lived (< 24h).
*   **Commits**: Atomic and descriptive (Conventional Commits).

### C. Secure SDLC (Software Development Life Cycle)
Security is baked into every step, not an afterthought.

1.  **Planning**: Threat Modeling (What can go wrong?).
2.  **Coding**: Secure Coding Standards (Ruff, Mypy, SonarLint).
3.  **Build**: Dependency Scanning (Safety, Trivy).
4.  **Test**: Automated Security Tests (Bandit).
5.  **Deploy**: Immutable Infrastructure (Docker).

## 3. Rituals
*   **Daily**: Check Kanban, Review `task.md`.
*   **Weekly**: Codebase Audit, Dependency Updates.
*   **Milestone**: Update `PROJECT_HISTORY.md` and `DESIGN_ROADMAP.md`.
