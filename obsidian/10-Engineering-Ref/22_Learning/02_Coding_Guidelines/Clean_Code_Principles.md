# Clean, Robust, & Secure Code Principles

This guide serves as the standard for all code written in the CNIAP Enterprise project. It balances academic correctness with "Industrial Grade" pragmatism.

## 1. Clean Code (The "Why" & "How")

### Principle: KISS (Keep It Simple, Stupid)
**Don't be clever.** Clever code is hard to debug.
- **BAD**: One-liner list comprehensions nested 3 levels deep.
- **GOOD**: Explaining steps with variables.

### Principle: DRY (Don't Repeat Yourself)
Extract common logic into `services/` or `utils/`.
- **Example**: If you calculate "Remaining Quota" in 3 different API endpoints, make it a function `BillingService.calculate_quota(user)`.

### Principle: Self-Documenting Code
Comments explain **WHY**, not **WHAT**.
```python
# BAD
# Check if x is greater than 10
if x > 10: ...

# GOOD
# We cap the speed to 10Mbps during peak hours (18:00-22:00)
if current_speed > MAX_PEAK_SPEED: ...
```

---

## 2. Robust Code (Reliability)

### Circuit Breaker Pattern (Resilience)
When the RADIUS Server is down, don't let the API hang for 30 seconds for every request. Fail fast.
- **Implementation**: We use `tenacity` for retries, but stop after 3 attempts.

### Graceful Error Handling
Never let a raw 500 Internal Server Error reach the user.
- **Pattern**: Catch specific exceptions and re-raise typically typed HTTP Exceptions.
```python
try:
    process_payment()
except PaymentGatewayTimeout:
    raise HTTPException(status_code=503, detail="Payment system busy, try later.")
```

---

## 3. Secure Code (Defense in Depth)

### Zero Trust Input Validation
**Never trust `req.body`.** Even if the frontend says it's a number, it might be a SQL Injection string.
- **Standard**: All Inputs MUST be validated by Pydantic Schemas (`schemas/`).

### Secret Management
**NEVER commit secrets to Git.**
- **BAD**: `SECRET_KEY = "mysecret"` in `config.py`.
- **GOOD**: `SECRET_KEY = os.getenv("SECRET_KEY")`.

### Safe Database Access
**SQL Injection Prevention**:
- **BAD**: `f"SELECT * FROM users WHERE name = '{name}'"`
- **GOOD**: `session.exec(select(User).where(User.name == name))` (SQLAlchemy handles escaping).
