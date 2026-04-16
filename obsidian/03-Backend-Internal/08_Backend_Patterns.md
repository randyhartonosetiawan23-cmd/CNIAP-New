# Backend Development Patterns

## 1. Async Database Access
**Goal**: Prevent blocking the event loop during I/O operations.

### ❌ Naive Approach (Blocking)
Using standard `def` with blocking IO calls freezes the server for everyone else while waiting.
```python
# BAD
@app.get("/users")
def get_users():
    # This blocks the entire thread!
    time.sleep(1) 
    return db.query(User).all()
```

### ✅ Professional Approach (Non-Blocking)
Using `async def` and `await` allows the server to handle other requests while waiting for the DB.
```python
# GOOD
@app.get("/users")
async def get_users(db: AsyncSession = Depends(get_session)):
    # Await releases control back to event loop
    result = await db.execute(select(User))
    return result.scalars().all()
```

---

## 2. Service-Repository Pattern
**Goal**: Decouple Business Logic from Database Access.

### ❌ Naive Approach (Fat Controller)
Putting all logic in the route function. Hard to test, hard to reuse.
```python
# BAD: Logic mixed with HTTP handling
@router.post("/buy")
async def buy_plan(user_id: int, plan_id: int, db: Session):
    user = db.query(User).get(user_id)
    if user.balance < 10000:
        raise HTTPException(400, "No money")
    user.balance -= 10000
    db.commit()
    return {"status": "ok"}
```

### ✅ Professional Approach (Layered)
**Route** handles HTTP. **Service** handles Logic. **Repository** handles DB.

**api/v1/endpoints/billing.py**:
```python
@router.post("/buy")
async def buy_plan(
    plan_id: int, 
    current_user: User = Depends(get_current_user),
    billing_service: BillingService = Depends(get_billing_service)
):
    # Clean and readable!
    await billing_service.purchase_plan(user=current_user, plan_id=plan_id)
    return {"status": "ok"}
```

**services/billing_service.py**:
```python
class BillingService:
    async def purchase_plan(self, user: User, plan_id: int):
        if user.balance < 10000:
             raise CreditInsufficientError()
        # ... logic ...
```

---

## 3. Dependency Injection
**Goal**: Invert control for easier testing and modularity.

### ✅ Professional Approach
FastAPI `Depends` power.
```python
def get_settings():
    return Settings()

@app.get("/info")
async def info(settings: Settings = Depends(get_settings)):
    return {"app_name": settings.app_name}
```
*Why? In tests, you can override `get_settings` to inject a mock config easily.*
