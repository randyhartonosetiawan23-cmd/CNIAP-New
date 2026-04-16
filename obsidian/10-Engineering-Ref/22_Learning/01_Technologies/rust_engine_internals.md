# Rust Engine Internals

## 1. Why Rust?
For a CNIAP Enterprise managing thousands of concurrent students, Python is too slow for the "Hot Path" (Packet Processing).
- **No Garbage Collector**: Predictable latency (no "stop-the-world" pauses).
- **Memory Safety**: Borrow Checker prevents segmentation faults and buffer overflows (critical for security).
- **Concurrency**: `Takio` runtime allows handling thousands of UDP packets on a few threads.

## 2. Architecture
The Rust Engine is a standalone binary/container (`rust_engine`) that acts as a **High-Performance Middleware**.

### Core Modules
1.  **Packet Parser**:
    - Uses zero-copy techniques to parse raw UDP bytes into RADIUS structures.
    - Strictly validates attributes (AVP) against RFC dictionaries.

2.  **State Manager (Redis/SQLx)**:
    - Maintains the "Session Table" in Redis.
    - Asynchronously writes Audit Logs to PostgreSQL via `sqlx` (Connection Pool).

3.  **SNMP Poller**:
    - A multi-threaded module that polls Network Switches (Mikrotik/Cisco) for OIDs (CPU, Traffic).
    - Uses `tokio::spawn` to poll 100+ devices in parallel without blocking.

## 3. Integration with FreeRADIUS
We use **FFI (Foreign Function Interface)** or **RLM_REST/RLM_EXEC** patterns.
- FreeRADIUS receives the packet.
- Instead of processing logic in unmaintainable Perl/Python scripts, it forwards the request to the Rust Engine (via high-speed internal HTTP or socket).
- Rust Engine makes the decision (Accept/Reject + Attributes) and replies.

## 4. Code Safety
- **Result<T, E>**: No Exceptions. All errors must be handled explicitly.
- **Clippy**: Lints for performance and correctness are enforced in CI.
