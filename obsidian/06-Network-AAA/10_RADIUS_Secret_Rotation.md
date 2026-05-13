# RADIUS Secret Rotation Procedure (Enterprise / NOC Standard)

**Date:** 2026-05-13  
**Scope:** RADIUS Authentication, Authorization, and Accounting (AAA) Core Security  
**Impact:** NAS communication integrity, shared secret synchronization, BlastRADIUS resilience

---

## 1. Overview

The RADIUS protocol relies fundamentally on a shared secret to authenticate NAS requests and encrypt sensitive payload payloads (e.g., User-Password attributes). Mitigating advanced network injection vectors (such as **BlastRADIUS** CVE-2024-3596) requires the enforcement of highly random cryptographic parameters alongside an established zero-downtime rotation protocol.

---

## 2. Shared Secret Cryptographic Standards

To comply with 2026 Enterprise Security frameworks, all provisioned RADIUS shared secrets must conform to the following boundaries:
*   **Minimum Length:** 32 characters.
*   **Entropy Generation:** Generated via a verified Cryptographically Secure Pseudo-Random Number Generator (CSPRNG).
*   **Encoding:** URL-safe Base64 or continuous highly diverse alphanumeric strings. Avoid space characters or quotes that could break configuration parsing engines.

---

## 3. Comprehensive Rotation Protocol

### Phase 1: Cryptographic Generation
Execute the following terminal sequence to instantiate a compliant shared secret string:
```bash
openssl rand -base64 32
```

### Phase 2: Configuration Injection
Inject the new secret directly into the active persistent environment matrix:
*   **Target URI:** `deployment/environments/dev/infrastructure.env` (or equivalent production vault target).
```ini
RADIUS_SECRET="<GENERATED_SECRET_STRING>"
```

### Phase 3: Edge Routing Hardware Reconciliation
Access edge routing infrastructure (e.g., MikroTik WinBox CLI terminal) to synchronize the persistent shared secret mapping without dropping established client tunnels:
```routeros
/radius set [find] secret="<GENERATED_SECRET_STRING>"
```

### Phase 4: Container Orchestration Reload
Trigger an explicit container reload event to pull updated variable contexts into the embedded FreeRADIUS authentication daemon:
```bash
docker compose -p cniap-v2 -f deployment/docker-compose.dev.yml restart radius
```

### Phase 5: NOC Observability & Verification
Monitor real-time syslog ingestions to confirm zero authentication request rejects following the rotation cycle:
```bash
docker compose -p cniap-v2 -f deployment/docker-compose.dev.yml logs --tail=100 -f radius
```

---

## 4. Architectural Safeguards & Hardening Constraints

*   **Message Authenticator Purity:** The FreeRADIUS engine configuration (`clients.conf`) strictly enforces `require_message_authenticator = yes` across all incoming subnets. Packets lacking valid cryptographic Message-Authenticator hashes are dropped immediately.
*   **Vault Decoupling:** Shared secrets are dynamically resolved at startup by container entry scripts. Core code files and configuration templates never hardcode plaintext client keys.
