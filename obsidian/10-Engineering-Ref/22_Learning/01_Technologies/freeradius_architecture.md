# FreeRADIUS Architecture

## 1. What is FreeRADIUS?
The industry-standard Open Source RADIUS server. It modular, scalable, and complex. It uses a "Request Processing Chain" architecture.

## 2. Configuration Structure (`/etc/raddb`)
- **radiusd.conf**: Main configuration (ports, logging).
- **clients.conf**: Defines the NAS (Network Access Servers) - i.e., the Routers allowed to talk to RADIUS. Defines the `Shared Secret`.
- **dictionary**: Defines vendor-specific attributes (VSAs) like `Mikrotik-Rate-Limit`.

### Sites-Enabled (`default`)
This defines the processing logic for packets.
1.  **Authorize**: receive Access-Request. Check User/Password. Determine group/profile.
2.  **Authenticate**: Verify password hash (PAP/CHAP/MS-CHAPv2).
3.  **Post-Auth**: If success, send Reply attributes (VLAN ID).
4.  **Accounting**: Log the session start/stop.

## 3. Our Customization
We do **not** use the default "Users File" (text file). We use a **SQL/REST** hybrid approach.

- **Mod SQL**: Configured to query our PostgreSQL database directly for simple Auth checks.
- **Mod Exec / REST**: For complex policies (e.g., "Allow valid user but at reduced speed because quota is 90% full"), FreeRADIUS calls our **Backend/Rust Engine**.

## 4. Troubleshooting
- **Debug Mode**: `radiusd -X`. This is the single most useful command. It prints the entire decision tree for every packet to stdout.
- **Radtest**: A CLI tool to simulate a NAS.
    ```bash
    radtest user password localhost 10 testing123
    ```
