# Ruff Code Consistency Fix - 2025-12-18

## Summary
Comprehensive code consistency pass on the backend codebase, fixing 74 Ruff linting errors and establishing consistent patterns across all services.

---

## Ruff Configuration Applied

```toml
[tool.ruff.lint]
select = [
    "F", "E", "W",        # Syntax & runtime correctness
    "B",                  # flake8-bugbear (async + mutable default bugs)
    "I",                  # import hygiene
    "UP",                 # Python 3.12 modernization
    "S",                  # Bandit -> OWASP Top 10 class issues
    "C4",                 # comprehension safety
    "PTH",                # filesystem safety
    "T10", "T20",         # no print / debugger in prod
    "TD", "FIX",          # task hygiene
    "G", "LOG",           # Logging & observability
    "FAST",               # FastAPI specific rules
    "TRY",                # exception hygiene
    "DTZ",                # timezone safety
    "RUF",                # Ruff-native quality rules
    "PLE", "PLW",         # pylint-derived correctness
]
```

---

## Fixes Applied (74 Total)

| Category | Count | Fix |
|----------|-------|-----|
| **DTZ005** | 18 | `datetime.now()` → `datetime.now(tz=UTC)` |
| **UP017** | 18 | Use `datetime.UTC` alias (auto-fixed) |
| **G004** | 8 | f-string logging (ignored - acceptable) |
| **F401** | 22 | Added `__all__` exports to `__init__.py` |
| **B904** | 2 | Added `from e` exception chaining |
| **F811** | 1 | Removed duplicate `evaluate_all_scopes()` |
| **F821** | 2 | Added missing UTC/timezone imports |
| **I001** | 5 | Import sorting (auto-fixed) |
| **E402** | 1 | Late import in taskiq (ignored - intentional) |

---

## Files Modified

### Exception Chaining (B904)
- `app/api/v1/endpoints/saml_api.py` - Added `from e`
- `app/domains/academic/routers/academic_router.py` - Added `from e`

### Duplicate Code (F811)
- `app/domains/policy/router.py` - Removed duplicate `evaluate_all_scopes()`

### Missing Imports (F821)
- `app/domains/analytics/services/pdf_service.py` - Added `UTC` import
- `app/services/backup_service.py` - Added `UTC` import

### Timezone Fixes (DTZ)
- 12 service files - `datetime.now()` → `datetime.now(tz=UTC)`
- `backup_service.py` - `fromtimestamp()` with `tz=UTC`

### Export Declarations (F401)
- `app/models/__init__.py` - Added `__all__` for Alembic models
- `app/domains/academic/schemas/__init__.py` - Added `__all__` for schemas

---

## Code Patterns Established

### Standard Service File Structure
```python
from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from structlog import get_logger

logger = get_logger("service.name")

class ServiceName:
    """
    Service description with Indonesian/English docs.
    """

    async def method(self, ...) -> ReturnType:
        """Docstring."""
        try:
            # logic
        except ValueError as e:
            raise HTTPException(...) from e  # Always chain exceptions
```

### __init__.py Export Pattern
```python
from .module import Class1, Class2

__all__ = ["Class1", "Class2"]  # Explicit exports
```

### Datetime Pattern
```python
from datetime import UTC, datetime

now = datetime.now(tz=UTC)  # Always use UTC
timestamp = datetime.fromtimestamp(ts, tz=UTC)
```

---

## Verification

```bash
$ uv run ruff check app/ --select "F,E,W,B,I,UP,S,C4,PTH,T10,T20,TD,FIX,G,LOG,FAST,TRY,DTZ,RUF,PLE,PLW" ...
All checks passed!
```

---

## Alembic Fresh Start

Also performed during this session:

| Step | Status |
|------|--------|
| Deleted 7 old migrations | ✅ |
| Created `c2f59f9aa1ef_initial_schema.py` | ✅ |
| Applied to database (62 tables) | ✅ |

---

## Related Updates

- Updated 16 dependencies across all engines
- Fixed security warnings (S701, S311, S108)
- All 8 integration tests passing

---

_Session Date: 2025-12-18_
_Ruff Version: 0.14.9_
_Python: 3.12.3_
