# OWASP ASVS 5.0 Mapping

The **Application Security Verification Standard (ASVS)** is a comprehensive framework of security requirements and controls. This document maps key ASVS 5.0 controls to the CNIAP Enterprise implementation.

## Level 2 (Standard) Implementation

### V2: Authentication Verification Requirements
| ID | Description | NMS Implementation | Status |
|----|-------------|--------------------|--------|
| **2.1.1** | Verify that passwords define complexity (length, charset). | `zod` schema on Frontend + `passlib` policies. Min 12 chars. | ✅ Implemented |
| **2.1.2** | Verify blocked common passwords. | Checks against `CommonPasswordValidator`. | 🚧 In Progress |
| **2.1.7** | Verify password masking on entry. | Frontend input `type="password"`. | ✅ Implemented |
| **2.2.1** | Verify multi-factor authentication (MFA) availability. | Not yet implemented. | ⏳ Planned |

### V3: Session Management Verification Requirements
| ID | Description | NMS Implementation | Status |
|----|-------------|--------------------|--------|
| **3.1.1** | Verify session tokens are strong/random. | JWT signed with HS256/ES256 and high-entropy secret. | ✅ Implemented |
| **3.2.1** | Verify tokens expire automatically. | JWT `exp` claim set to 15 minutes. Refresh token 7 days. | ✅ Implemented |
| **3.2.3** | Verify logout invalidates the session. | Redis implementation blacklists tokens on logout. | ✅ Implemented |

### V4: Access Control Verification Requirements
| ID | Description | NMS Implementation | Status |
|----|-------------|--------------------|--------|
| **4.1.1** | Verify Principle of Least Privilege. | RBAC System (Admin, Operator, User). | ✅ Implemented |
| **4.2.1** | Verify access control fails securely (Deny by default). | Backend dependencies `get_current_active_user` enforce role checks before function execution. | ✅ Implemented |

### V5: Validation, Sanitization and Encoding
| ID | Description | NMS Implementation | Status |
|----|-------------|--------------------|--------|
| **5.1.3** | Verify input validation is performed server-side. | Pydantic Models (`schemas/`) validate all payloads strictly. | ✅ Implemented |
| **5.3.1** | Verify output encoding (XSS prevention). | React automatically escapes variables in JSX. | ✅ Implemented |
| **5.5.1** | Verify SQL Injection prevention. | SQLModel (SQLAlchemy) uses parameterized queries. | ✅ Implemented |

### V14: Configuration
| ID | Description | NMS Implementation | Status |
|----|-------------|--------------------|--------|
| **14.2.1** | Verify dependencies are updated. | `pnpm audit` and `safety` check in CI/CD pipeline. | ✅ Implemented |
| **14.4.1** | Verify HTTP headers (HSTS, CSP). | FastAPI Middleware `TrustedHostMiddleware`, `CORSMiddleware`. | ✅ Implemented |

## Implementation Notes
- **JWT Handling**: We adhere to stateless authentication but use Redis for "stateful" revocation (Hybrid approach).
- **Zero Trust**: See [[knowledge_base/03_security_zero_trust|Zero Trust Guide]].
