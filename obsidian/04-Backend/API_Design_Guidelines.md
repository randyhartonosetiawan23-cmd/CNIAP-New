# API Design Guidelines

## 1. Response Envelope Principle
Every API response MUST be predictable. Do not return raw lists `[]`.

### Standard Success Response
```json
{
  "status": "success",
  "data": {
    "id": 123,
    "username": "shin"
  },
  "meta": null
}
```

### Standard List Response
```json
{
  "status": "success",
  "data": [ ... ],
  "meta": {
    "page": 1,
    "limit": 10,
    "total_items": 500,
    "total_pages": 50
  }
}
```

## 2. Error Handling
Never return `500 Internal Server Error` with a stack trace.

### Invalid Request (400)
```json
{
  "status": "error",
  "code": "VALIDATION_ERROR",
  "message": "Invalid email format",
  "details": {
    "field": "email",
    "value": "not-an-email"
  }
}
```

### Authentication Failed (401)
```json
{
  "status": "error",
  "code": "AUTH_INVALID_TOKEN",
  "message": "Token expired or invalid"
}
```

## 3. URL Naming Conventions
- **Resource Names**: Plural nouns. `/users`, `/devices`.
- **Actions**: Use HTTP Verbs, not URL verbs.
    - BAD: `POST /users/create`
    - GOOD: `POST /users`
- **Sub-resources**: `/users/{id}/audit-logs`

## 4. Date & Time
ALWAYS use **UTC ISO-8601**.
- BAD: `2024-10-10 10:00:00` (Ambiguous timezone)
- GOOD: `2024-10-10T10:00:00Z`
