# SQLModel Best Practices

## 1. The N+1 Query Problem
Fetching a list of users and then fetching their plans one by one is a performance killer.

### ❌ The Problem
```python
users = session.exec(select(User)).all() # 1 Query
for user in users:
    print(user.plan.name) # N Queries (one per user)
```

### ✅ The Solution (Eager Loading)
Use `.options(selectinload(...))` to fetch relationships in 1 extra query.
```python
stmt = select(User).options(selectinload(User.plan))
users = session.exec(stmt).all()
# Accessing user.plan is now instant (in-memory)
```

## 2. Migrations (Alembic)
Never change database models manually. Always use Alembic.

1.  **Modify Model**: Change `models/user.py`.
2.  **Generate Migration**: `make migrate m="added phone number"`
    - This creates a version file in `alembic/versions/`.
3.  **Apply**: `make migrate` runs `alembic upgrade head`.

## 3. Session Management
Always use the `get_session` dependency. It ensures:
1.  Connection is created from the pool.
2.  Transaction is started.
3.  **Auto-Rollback** on error.
4.  Connection is closed (returned to pool) after request.

```python
async def get_session() -> AsyncSession:
    async with async_session_factory() as session:
        yield session
        # Session closes here automatically
```
