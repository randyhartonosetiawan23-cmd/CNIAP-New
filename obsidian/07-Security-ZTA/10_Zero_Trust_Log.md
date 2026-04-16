# Zero Trust Implementation Guide

**"Never Trust, Always Verify"**

In CNIAP Enterprise, Zero Trust is not just a buzzword; it is implemented at the code level across all containers (Backend, Frontend, Rust Engine).

## 1. Identity Level (Verify Explicitly)
Every request, even internal ones from the Frontend, must carry a valid JWT.

### Python Backend Implementation
We use FastAPI Dependencies to enforce this on every route.

```python
# GOOD: Enforcing identity on every protected route
@router.get("/users/me", response_model=UserPublic)
def read_users_me(
    current_user: Annotated[User, Depends(get_current_active_user)]
):
    return current_user

# BAD: Assuming internal network is safe
@router.get("/admin/dump")
def dump_db():
    # Vulnerable! No auth check.
    return db.query(User).all()
```

## 2. Network Level (Least Privilege)
Services run in isolated Docker networks. Only necessary ports are exposed.

- **Frontend**: Cannot access DB directly. Must go through Backend API.
- **Backend**: Can access DB, Redis, RabbitMQ.
- **Radius Server**: Cannot access Frontend.

*See [[architecture/infrastructure|Infrastructure Diagram]] for visual isolation.*

## 3. Data Level (Input Validation)
Never trust input, even from the database (Defense in Depth).

### Rust Engine Example (Input Sanitization)
The Rust engine processes raw UDP packets from NAS. These are treated as hostile.

```rust
// GOOD: Parse and validate before using
pub fn parse_radius_packet(data: &[u8]) -> Result<RadiusPacket, Error> {
    if data.len() < 20 {
        return Err(Error::PacketTooShort);
    }
    // ... meticulous parsing ...
}
```

## 4. Policy Enforcement (Micro-Segmentation)
Users are isolated via VLANs (Dynamic VLAN assignment via RADIUS).
- **Staff VLAN (10)**: Access to internal servers.
- **Student VLAN (20)**: Internet access only. Client isolation enabled on AP.

This is enforced by the **Policy Service**:
```python
def get_vlan_for_user(user: User) -> int:
    if user.role == RoleEnum.ADMIN:
        return 10
    return 20 # Students
```
