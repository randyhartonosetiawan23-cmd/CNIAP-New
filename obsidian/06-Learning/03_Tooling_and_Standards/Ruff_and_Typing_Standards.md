# Tooling & Standards: Ruff & Mypy

We don't use tools to be annoying; we use them to eliminate entire classes of bugs before they happen.

## 1. Ruff (The Linter)

We use **Ruff** because it is fast (Rust-based) and strict. It replaces `flake8`, `isort`, and `black`.

### Key Rules We Enforce & Why

#### `B008`: Do not perform function calls in argument defaults.
**Why?**: Default arguments are evaluated **ONCE** at definition time, not every call.
```python
# BAD (Mutable Default Argument Bug)
def add_tag(tag, tags=[]): 
    tags.append(tag)
    return tags
    # Call 1: ['a']
    # Call 2: ['a', 'b'] !!! (Shared list)

# GOOD
def add_tag(tag, tags=None):
    if tags is None: tags = []
    # ...
```

#### `F401`: Module imported but unused.
**Why?**: Keeps the codebase clean and imports fast. Ruff auto-removes these on save.

#### `UP006`: Use `list` instead of `List` for type annotation.
**Why?**: Python 3.9+ supports standard collection generics. It's cleaner.

---

## 2. Type Checking (Mypy)

We run `mypy --strict`. This is non-negotiable for Core logic.

### Handling `Any`
Avoid `Any` like the plague. It disables the type checker.
- **BAD**: `def process(data: Any): ...`
- **GOOD**: Use Pydantic Models or specific types.

### Generic Types
When a function works on multiple types, use Generics.
```python
T = TypeVar("T")
def first_item(items: list[T]) -> T | None:
    return items[0] if items else None
```

### Protocols (Duck Typing)
If you need an object that "quacks like a duck" (has a `.close()` method), use `Protocol`.
```python
class Closable(Protocol):
    def close(self) -> None: ...

def close_resource(res: Closable):
    res.close()
```
