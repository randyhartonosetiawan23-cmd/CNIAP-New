# Core Concepts: Networking & Protocols

## 1. RADIUS (Remote Authentication Dial-In User Service)
RADIUS is a networking protocol, operating on ports 1812 (Auth) and 1813 (Acct), that provides centralized Authentication, Authorization, and Accounting (AAA) management.

### Key Packet Build
- **Access-Request**: Sent by the NAS to the RADIUS server. Contains Username, Password, NAS-IP.
- **Access-Accept**: Server response allowing access. Can send attributes like `Mikrotik-Rate-Limit` to control speed.
- **Access-Reject**: Server response denying access.
- **Accounting-Request** (Start/Stop/Interim): Used to log session duration and data (Input/Output Octets).

### Implementation in CNIAP Enterprise
We use **FreeRADIUS** as the frontend server. It handles the raw protocol UDP parsing.
- **Auth**: FreeRADIUS queries our API (via REST) or DB to check credentials.
- **Acct**: FreeRADIUS forwards packets to our **Rust Engine** or Backend for processing. We prefer Rust for high-throughput accounting ingestion.

## 2. CoA (Change of Authorization)
CoA (RFC 3576) allows the RADIUS server to send commands BACK to the NAS without waiting for the NAS to send a request.
- **Port**: 3799 (usually).
- **Use Case**:
    - Kick a user immediately when their plan expires.
    - Change bandwidth limit dynamically (Turbo Boost).

## 3. SNMP (Simple Network Management Protocol)
Used for monitoring device health (CPU, RAM, Interface Traffic) from Routers/Switches.
- **Protocol**: UDP 161.
- **OIDs (Object Identifiers)**:
    - `.1.3.6.1.2.1.1.1.0`: System Description.
    - `.1.3.6.1.2.1.1.5.0`: System Name.
    - `.1.3.6.1.2.1.2.2.1.10.x`: Interface Inbound Octets.

## 4. Services-Repository Pattern
We use this architectural pattern to separate concerns in the Backend:
- **Repository Layer**: Direct database SQL interactions. "Get me user with ID X".
- **Service Layer**: Business Logic. "Get user, check if active, calculate remaining quota".
- **API Layer**: Route handling. "Receive JSON, call Service, return JSON".
