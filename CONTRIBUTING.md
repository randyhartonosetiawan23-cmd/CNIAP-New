# Contributing to CNIAP Enterprise

We welcome contributions to the **Campus Network Intelligence & Automation Platform (CNIAP)**!

## 🤝 Code of Conduct
We adopt the [Contributor Covenant](https://www.contributor-covenant.org/) code of conduct. Please be respectful and inclusive.

## 🛠️ Development Workflow
1.  **Fork the repository**.
2.  **Create a feature branch**: `git checkout -b feature/amazing-feature`.
3.  **Run Development Stack**:
    ```bash
    make dev
    ```
4.  **Verify Tests**:
    ```bash
    make test && make lint
    ```
5.  **Commit Changes**: Use [Conventional Commits](https://www.conventionalcommits.org/) (e.g., `feat: add new widget`, `fix: resolve auth race condition`).

## 🔍 Pull Request Process
1.  Ensure all tests pass.
2.  Update the `README.md` if you changed any architecture or dependencies.
3.  Submit a Pull Request (PR) to the `main` branch.
4.  Request review from core maintainers.

## 🏗️ Architecture Guidelines
- **Rust Engine**: Keep strictly focused on Data Ingest. No business logic.
- **Go Engine**: Use for high-concurrency network tasks only.
- **Python**: Use for all complex business logic and AI/ML.
- **Frontend**: Use the Design System components (`GlassCard`, `Button`, etc.). do NOT use raw Tailwind unless necessary.

## 🐛 Reporting Bugs
Please use the GitHub Issues tab to report bugs. Include:
- Steps to reproduce.
- Expected vs Actual behavior.
- Logs and Screenshots.

Thank you for building the future of Campus Networks! 🚀
