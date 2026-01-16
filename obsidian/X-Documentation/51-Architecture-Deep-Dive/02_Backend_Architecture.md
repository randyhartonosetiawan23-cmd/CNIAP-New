# Arsitektur Backend (FastAPI + DDD)

> **Version**: 2.2.0  
> **Last Updated**: 17 Januari 2026  
> **Status**: ✅ Production Ready  
> **Framework**: FastAPI 0.128+ | **Python**: 3.13+  
> **Paradigma**: Domain-Driven Design + Clean Architecture

---

## 1. Context & Rationale

### 1.1 Mengapa FastAPI?
CNIAP memilih FastAPI sebagai framework backend utama karena:

| Kriteria | FastAPI | Alternatif (Django/Flask) |
| :--- | :--- | :--- |
| **Performance** | Async-native, setara Node/Go | Sync-based, lebih lambat |
| **Type Safety** | Native type hints + Pydantic | Manual validation |
| **Documentation** | Auto-generated OpenAPI | Manual |
| **Developer Experience** | Excellent IDE support | Good |
| **Learning Curve** | Moderate | Low-Moderate |

### 1.2 Mengapa Domain-Driven Design?
Kompleksitas CNIAP (17 domain, 100+ use cases) membutuhkan organisasi kode yang:
- **Modular**: Setiap domain bisa dikembangkan independen
- **Scalable**: Tim berbeda bisa bekerja paralel
- **Maintainable**: Perubahan terisolasi di domain-nya
- **Testable**: Unit test per domain tanpa coupling

---

## 2. Layer Architecture

### 2.1 Diagram Layer
```
┌─────────────────────────────────────────────────────────────────┐
│                         API LAYER                                │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │  Routers (api/v1/)  │  Request/Response Models  │  Auth    ││
│  └─────────────────────────────────────────────────────────────┘│
└───────────────────────────────┬─────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                      APPLICATION LAYER                           │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │  Services (domain/services/)  │  Use Cases  │  DTOs         ││
│  └─────────────────────────────────────────────────────────────┘│
└───────────────────────────────┬─────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                        DOMAIN LAYER                              │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │  Models (domain/models/)  │  Value Objects  │  Domain Events││
│  └─────────────────────────────────────────────────────────────┘│
└───────────────────────────────┬─────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                    INFRASTRUCTURE LAYER                          │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │  Repositories  │  External APIs  │  Database  │  Cache      ││
│  └─────────────────────────────────────────────────────────────┘│
└─────────────────────────────────────────────────────────────────┘
```

### 2.2 Layer Responsibilities

| Layer | Responsibility | Can Depend On |
| :--- | :--- | :--- |
| **API** | HTTP handling, routing, auth | Application |
| **Application** | Use case orchestration, business logic | Domain, Infrastructure |
| **Domain** | Core business entities, rules | None (pure) |
| **Infrastructure** | Database, cache, external APIs | Domain |

---

## 3. Domain Structure

### 3.1 Standard Domain Layout
```
domains/{domain_name}/
├── __init__.py
├── models/              # SQLAlchemy models
│   ├── __init__.py
│   ├── {entity}.py
│   └── {value_object}.py
├── schemas/             # Pydantic schemas (DTOs)
│   ├── __init__.py
│   ├── {entity}_request.py
│   └── {entity}_response.py
├── services/            # Business logic
│   ├── __init__.py
│   └── {entity}_service.py
├── repositories/        # Data access (optional)
│   └── {entity}_repo.py
├── events/              # Domain events (optional)
│   └── {entity}_events.py
└── exceptions.py        # Domain-specific exceptions
```

### 3.2 Domain List
| Domain | Description | Key Entities |
| :--- | :--- | :--- |
| `identity` | User, Role, Permission | User, Role, Permission, Department |
| `auth` | Authentication | Session, Token, MFA |
| `radius` | RADIUS integration | RadCheck, RadAcct, NAS |
| `policy` | Access policies | Policy, Rule, Condition, Action |
| `billing` | Voucher & payments | Voucher, Package, Transaction |
| `topology` | Network mapping | Device, Interface, Link |
| `analytics` | Reporting | DailyUsage, Report, Widget |
| `automation` | Config management | Task, Template, Schedule |
| ... | ... | ... |

---

## 4. Request Flow

### 4.1 Typical Request Flow
```mermaid
sequenceDiagram
    actor Client
    participant Router as API Router
    participant Deps as Dependencies
    participant Service as Domain Service
    participant Repo as Repository
    participant DB as PostgreSQL

    Client->>Router: HTTP Request
    Router->>Deps: Validate Auth (JWT)
    Deps->>Deps: Check Permission
    Deps-->>Router: Current User
    Router->>Service: Call service method
    Service->>Repo: Query/Mutate data
    Repo->>DB: SQL Query
    DB-->>Repo: Result
    Repo-->>Service: Domain objects
    Service->>Service: Apply business logic
    Service-->>Router: Response DTO
    Router-->>Client: HTTP Response
```

### 4.2 Dependency Injection
```python
# api/deps.py
async def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: AsyncSession = Depends(get_db)
) -> User:
    # Validate token, get user
    ...

def require_permission(permission: str):
    async def checker(user: User = Depends(get_current_user)):
        if not user.has_permission(permission):
            raise HTTPException(403)
        return user
    return checker

# api/v1/users.py
@router.get("/")
async def list_users(
    user: User = Depends(require_permission("user:read")),
    service: UserService = Depends()
):
    return await service.list_all()
```

---

## 5. Error Handling

### 5.1 Exception Hierarchy
```python
# Base exceptions
class AppException(Exception):
    def __init__(self, code: str, message: str, status_code: int = 400):
        self.code = code
        self.message = message
        self.status_code = status_code

# Domain exceptions
class NotFoundError(AppException):
    def __init__(self, entity: str, id: Any):
        super().__init__(
            code="NOT_FOUND",
            message=f"{entity} with id {id} not found",
            status_code=404
        )

class PermissionDeniedError(AppException):
    def __init__(self, reason: str):
        super().__init__(
            code="PERMISSION_DENIED",
            message=reason,
            status_code=403
        )
```

### 5.2 Global Exception Handler
```python
@app.exception_handler(AppException)
async def app_exception_handler(request: Request, exc: AppException):
    return ORJSONResponse(
        status_code=exc.status_code,
        content={
            "error": exc.code,
            "message": exc.message,
            "request_id": request.state.request_id
        }
    )
```

---

## 6. Trade-offs & Decisions

### 6.1 Design Decisions

| Decision | Rationale | Trade-off |
| :--- | :--- | :--- |
| **Async everywhere** | Performance, scalability | Complexity, debugging harder |
| **DDD structure** | Maintainability, modularity | Initial setup overhead |
| **Pydantic v2** | Speed, better validation | Migration from v1 |
| **SQLAlchemy 2.0** | Modern async, type safety | Learning curve |
| **No ORM for analytics** | Performance on large queries | Manual SQL needed |

### 6.2 Future Evolution
1. **gRPC for internal services**: Replace REST for Go/Rust communication
2. **Event Sourcing**: For audit-critical domains (billing)
3. **CQRS**: Separate read/write models for analytics
4. **Microservices**: Split domains into separate services (if needed)

---

## 7. References

*   [FastAPI Best Practices](https://github.com/zhanymkanov/fastapi-best-practices)
*   [Clean Architecture by Robert C. Martin](https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html)
*   [Domain-Driven Design Reference](https://www.domainlanguage.com/ddd/reference/)
