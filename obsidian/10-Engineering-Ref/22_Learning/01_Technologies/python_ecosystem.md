# Python Ecosystem: Modern Backend Standards

## 1. FastAPI (The Framework)
FastAPI is a modern, high-performance web framework for building APIs with Python 3.12+.

### Key Features We Leverage:
- **Asynchronous (ASGI)**: Built on `Starlette`. Uses `async/await` to handle thousands of concurrent idle connections (Great for Waiting on DB/Redis).
- **Pydantic Models**: Data validation is baked in.
    ```python
    class UserCreate(BaseModel):
        username: str
        email: EmailStr # Automagic validation
    ```
- **Auto-Documentation**: Generates OpenAPI (Swagger UI) at `/docs` automatically.
- **Dependency Injection**: The `Depends()` system allows us to swap components (like DB sessions or Auth providers) easily for testing.

## 2. Ruff (The Linter)
Ruff is an extremely fast Python linter and formatter, written in Rust.
- **Why Ruff?**: It replaces `flak8`, `black`, `isort`, and `pyupgrade` combined, executing in milliseconds.
- **Strict Rules**: We enforce strict rules (e.g., `UP` for upgrade syntax, `I` for import sorting).
- **Pre-commit**: Ruff runs before every commit to ensure code quality.

## 3. Type Safety (Mypy)
Python is dynamic, but large projects need safety.
- **Mypy**: Implementation of Static Type Checking.
- **Usage**: Every function signature MUST have types.
    ```python
    # STRICT
    def calculate_total(price: Decimal, tax: float) -> Decimal:
        return price * Decimal(1 + tax)
    ```
- **Benefit**: Catches "AttributeError: 'NoneType' object has no attribute 'x'" at *compile time*, not runtime.
