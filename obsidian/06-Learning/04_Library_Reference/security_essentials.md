# Security Essentials: Passlib & PyJWT

## 1. Password Hashing (Passlib)
**Rule**: Never store plain text passwords. Never use MD5 or SHA1.

### Why Argon2?
We use `argon2-cffi`. It is **Memory Hard**, meaning it requires RAM to calculate. GPU farms (used by hackers) check millions of SHA1 hashes per second, but crumble against Argon2.

```python
from passlib.context import CryptContext

pwd_context = CryptContext(schemes=["argon2"], deprecated="auto")

def verify_password(plain, hashed):
    return pwd_context.verify(plain, hashed)

def get_password_hash(password):
    return pwd_context.hash(password)
```

## 2. JSON Web Tokens (PyJWT)
**Stateless Auth**: The server doesn't remember the user. The Token *is* the proof.

### Structure
- **Header**: Algorithm (`HS256`).
- **Payload**: User ID, Expiry (`exp`).
- **Signature**: `HmacSHA256(Header + Payload, SECRET_KEY)`.

### Best Practices
1.  **Always check expiry**: `jwt.decode(..., verify_exp=True)`.
2.  **Short TTL**: Access Tokens live 15 mins. Refresh Tokens live 7 days.
3.  **Algorithm Lock**: Explicitly allowing only `HS256` prevents "None Algorithm" attacks.
