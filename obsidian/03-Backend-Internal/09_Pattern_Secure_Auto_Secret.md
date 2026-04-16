# Pattern: Secure Auto-Generated Secrets

**Context**: When users create sensitive resources (e.g., NAS clients, API Keys, Passwords), relying on user input often leads to weak passwords (e.g., "admin", "123456").

**Pattern**: If the secret field is omitted by the user, the System (Backend) automatically generates a high-entropy secret using a cryptographically secure random number generator (CSPRNG).

## Implementation in CNIAP Enterprise

**Target**: `Nas` (Network Access Server) Shared Secret.

### 1. Schema (`schemas/nas.py`)

Make the secret field _Optional_ in the Create Schema.

```python
secret: SecretStr | None = Field(
    default=None,
    description="Shared Secret RADIUS. Kosongkan untuk auto-generate."
)
```

### 2. Service Logic (`services/nas_service.py`)

Use Python's `secrets` module (not `random`) for generation.

```python
import secrets
import string

if obj_in.secret is None:
    # 32 chars alphanumeric = ~190 bits entropy
    alphabet = string.ascii_letters + string.digits
    secret_val = "".join(secrets.choice(alphabet) for _ in range(32))
    obj_in.secret = SecretStr(secret_val)
```

### 3. Benefits

- **UX**: User doesn't need to think of a password.
- **Security**: Guarantees high entropy (brute-force resistant).
- **Zero Trust**: System defaults to maximum security without user intervention.
