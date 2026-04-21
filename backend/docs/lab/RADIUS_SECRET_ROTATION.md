# RADIUS Secret Rotation Procedure (Dev/Lab)

This document outlines the procedure for rotating RADIUS shared secrets within the CNIAP Dev/Lab environment.

## Overview

RADIUS relies on a shared secret for packet authenticity and attribute encryption. Compounding security risks (like BlastRADIUS) require strong secrets and periodic rotation.

## Secret Requirements

- **Length**: Minimum 32 characters.
- **Entropy**: Must be generated using a cryptographically secure random number generator.
- **Format**: ASCII-safe characters (Base64 is recommended).

## Rotation Steps

### 1. Generate New Secret
Generate a high-entropy secret using the following command:
```bash
openssl rand -base64 32
```

### 2. Update Environment
Update the `RADIUS_SECRET` in the environment configuration:
File: `deployment/environments/dev/infrastructure.env`

```ini
RADIUS_SECRET=your_new_secure_secret_here
```

### 3. Synchronize MikroTik
Log in to the MikroTik router and update the RADIUS client configuration to match the new secret.
```routeros
/radius set [find] secret="your_new_secure_secret_here"
```

### 4. Restart services
Restart the RADIUS container to pick up the new environment variable.
```bash
docker compose -p cniap-v2 -f deployment/docker-compose.dev.yml restart radius
```

### 5. Verify Connectivity
Check the RADIUS logs to ensure the NAS is still communicating successfully.
```bash
docker compose -p cniap-v2 -f deployment/docker-compose.dev.yml logs -f radius
```

## Security Best Practices

- **Zero Trust**: Secrets are injected via environment variables and never hardcoded in `clients.conf`.
- **Encryption**: In production, these secrets should be managed via a vault (e.g., HashiCorp Vault or Docker Secrets).
- **BlastRADIUS Mitigation**: Ensure `require_message_authenticator = yes` is set for all clients in `clients.conf`.
