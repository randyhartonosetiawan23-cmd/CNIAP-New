# Tenacity: Re-try Patterns for Resilience

## 1. The Fallacy of "Active Connection"
Networks blink. Database pools fill up. External APIs timeout.
If your code fails on the first error, it is **brittle**.

## 2. Using `@retry`

### Basic Retry (The "Hammer")
Retry endlessly until success. **Dangerous** (can cause infinite loops).
```python
@retry
def do_something_risky():
    ...
```

### Exponential Backoff (The "Polite Retry")
Wait 2s, then 4s, then 8s. Gives the failing service time to recover.
```python
from tenacity import retry, wait_exponential, stop_after_attempt

@retry(
    wait=wait_exponential(multiplier=1, min=2, max=10),
    stop=stop_after_attempt(5)
)
def call_external_api():
    # Only runs 5 times max, waiting longer each time.
    ...
```

## 3. Retry Specific Errors
Don't retry `ValueError` (it will never succeed). Only retry `ConnectionError`.
```python
@retry(retry=retry_if_exception_type(httpx.ConnectTimeout))
def fetch_data():
    ...
```
