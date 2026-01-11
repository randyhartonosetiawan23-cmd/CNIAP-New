# RADIUS Configuration Hardening

**Standard Support**: OWASP ASVS V3 (Session Management) & NIST Zero Trust.

This document details the hardening measures applied to FreeRADIUS configuration to secure the Authentication process (802.1X/EAP).

## 1. Credentials & Secrets

### Zero Trust Implementation

Hardcoded secrets (e.g., `testing123`) have been removed. All secrets are now injected via **Environment Variables** at runtime.

- **Clients/NAS Secret**: `$ENV{RADIUS_SECRET}` (Strong 32-byte Base64/Hex)
- **EAP Private Key Password**: `$ENV{RADIUS_CERT_PASS}`
- **Database Credentials**: `$ENV{DB_HOST}`, `$ENV{DB_USER}`, `$ENV{DB_PASS}`

### BlastRADIUS Mitigation

We explicitly enforce stricter packet verification to mitigate [BlastRADIUS (CVE-2024-3596)](https://blastradius.fail/).

- **`client.conf`**: `require_message_authenticator = yes`
- **`radiusd.conf`**: Global `require_message_authenticator = yes`
- **`limit_proxy_state`**: Enabled to prevent state exhaustion attacks.

## 2. EAP-TLS Configuration

### Protocol Hardening

We deprecated insecure protocols (MD5, TLS 1.0/1.1) in favor of modern standards.

| Setting            | Value                     | Rationale                                             |
| :----------------- | :------------------------ | :---------------------------------------------------- |
| `default_eap_type` | `peap`                    | Standard encrypted tunnel authentication.             |
| `tls_min_version`  | `"1.2"`                   | Prevents downgrade attacks to SSLv3/TLSv1.            |
| `tls_max_version`  | `"1.2"`                   | Stable. (TLS 1.3 support depends on OpenSSL version). |
| `cipher_list`      | `"HIGH:!aNULL:!MD5:!RC4"` | Disables weak ciphers (RC4/MD5).                      |

### Certificate Security

Private keys are encrypted and the password is secure-injected.
Path: `/etc/freeradius/3.0/certs/`

## 3. Backend Integration

The Codebase (`backend/`) has been updated to align with these changes:

- **Auto-Generated Secrets**: `NasService` automatically generates strong secrets if not provided during NAS creation.
- **Configuration**: `Settings` class now loads `RADIUS_CERT_PASS`.
