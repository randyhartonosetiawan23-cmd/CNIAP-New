# Logging Best Practices

## 1. Print vs Log
**NEVER usage `print()` in production code.**
- `print()` goes to stdout. It has no timestamp, no severity level (INFO/ERROR), and blocks the thread.
- `logger` handles formatting, routing (file vs console), and levels.

## 2. Structured Logging
Text logs are hard to regex. JSON logs are easy to query in Grafana/Kibana.

### Implementation (Structlog / Loguru)
```python
# Text Log (Human Friendly)
# [2024-10-10 10:00:00] ERROR User 123 failed payment: Timeout

# JSON Log (Machine Friendly)
{
  "timestamp": "2024-10-10T10:00:00Z",
  "level": "ERROR",
  "user_id": 123,
  "event": "payment_failed",
  "reason": "Timeout",
  "trace_id": "abc-123"
}
```

## 3. Contextual Logging
Whenever a request enters the API, generate a `request_id`. Pass this ID to every log message in that thread.
- If an error happens deep in the DB layer, you can search for `request_id="abc"` and see the *entire* user journey that led to that error.
