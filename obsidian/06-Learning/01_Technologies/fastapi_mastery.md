# FastAPI Mastery

## 1. Middleware Chain
Middleware intercepts every request before it reaches the route handler.

### Request Lifecycle
`Client Request` -> `TrustedHost` -> `CORS` -> `GZip` -> **`Custom LoggingMiddleware`** -> `Route Handler`

### Creating Custom Middleware
Used for audit logging or measuring request time.
```python
@app.middleware("http")
async def add_process_time_header(request: Request, call_next):
    start_time = time.time()
    response = await call_next(request) # Pass to next middleware/route
    process_time = time.time() - start_time
    response.headers["X-Process-Time"] = str(process_time)
    return response
```

## 2. Global Exception Handlers
Instead of try/except in every route, define global handlers.

```python
@app.exception_handler(CreditInsufficientError)
async def credit_exception_handler(request, exc):
    return JSONResponse(
        status_code=402,
        content={"message": "Please top up your balance first."}
    )
```

## 3. Background Tasks (Standard vs TaskIQ)
- **FastAPI `BackgroundTasks`**: Good for simple, quick tasks (send email) that run *after* response is sent but *on the same server worker*.
- **TaskIQ (RabbitMQ)**: Good for heavy tasks (video processing, bulk billing) that should run on *separate worker containers*.

**We use TaskIQ** for robustness and decoupling.
