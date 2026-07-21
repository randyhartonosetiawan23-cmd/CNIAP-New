# Coding Standards & Best Practices

<!-- 2026-07-20 / Update frontend references / Next.js replaced with Vite + React 19 SPA / Documentation consistency / none -->

## General Principles
- **Secure SDLC**: Security is not an afterthought. Sanitize inputs, use parameterized queries (via ORM), and follow least-privilege principles.
- **DRY (Don't Repeat Yourself)**: Extract common logic into services or utilities.
- **Type Safety**: Strictly use Type Hints in Python (`mypy` strict mode) and TypeScript in Frontend.

## detailed Guidelines

### Python (Backend)
1.  **Type Hinting**: All functions must have type hints for arguments and return values.
    ```python
    def get_user(user_id: UUID) -> User | None: ...
    ```
2.  **Service-Repository Pattern**:
    - **API Routes (`endpoints/`)**: Handle HTTP req/res, validation. Call Services.
    - **Services (`services/`)**: Business logic. Call Repositories/CRUD.
    - **Schemas (`schemas/`)**: Pydantic models for Data Transfer Objects (DTOs).
    - **Models (`models/`)**: Database tables (SQLModel).
3.  **Error Handling**: Use `HTTPException` with clear detail strings. Catch specific exceptions, never bare `except:`.
4.  **Linting**: Run `make lint` before committing.

### Frontend (Vite & React SPA)
1.  **Component Structure**:
    - `components/ui`: Generic UI components (buttons, inputs).
    - `components/features`: Business-specific components (e.g., `UserListTable`).
2.  **Data Fetching**: Use **React Query** for all server state. Avoid `useEffect` for data fetching.
3.  **Forms**: Use `react-hook-form` + `zod` for validation.

### Rust Information
1.  **Error Handling**: Use `Result<T, E>` everywhere. No `.unwrap()` in production code; use `?` operator or `expect("Reason")`.
2.  **Async**: Use `tokio` for I/O bound tasks.
3.  **Clippy**: Maintain code satisfying `cargo clippy`.

## Workflow
1.  **Branching**: `feature/feature-name`, `fix/bug-name`.
2.  **Commits**: Conventional Commits (`feat: add login`, `fix: resolve crash`).
3.  **PR Reviews**: Mandatory for merging to `main`.
