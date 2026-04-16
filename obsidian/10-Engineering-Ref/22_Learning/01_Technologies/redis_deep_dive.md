# Redis: High-Performance Caching & State

## 1. What is Redis?
**Redis (Remote Dictionary Server)** is an open-source, in-memory data structure store. It is used as a database, cache, and message broker.
- **In-Memory**: All data is stored in RAM, offering sub-millisecond response times.
- **Persistence**: Can save data to disk (RDB snapshots or AOF logs) to survive restarts.
- **Single-Threaded**: Uses an event loop model, avoiding context-switching overhead (though I/O threading exists in v6+).

## 2. Key Data Structures We Use
Unlike a simple Key-Value store (like Memcached), Redis supports complex types:

### A. Strings (Standard Cache)
Used for simple key-value pairs with Expiration (TTL).
- **Usage**: Storing temporary auth tokens or OTPs.
- **Command**: `SETex session:123 300 "Active"` (Expires in 300s).

### B. Hashes (Object Caching)
Used to store objects without serialization overhead.
- **Usage**: Caching User Profile data to avoid DB hits during RADIUS Auth.
- **Structure**: `HSET user:1001 name "John" plan "Gold" quota_left "5GB"`
- **Benefit**: You can update just the `quota_left` field atomically without rewriting the whole object.

### C. Sets (Unique Collections)
- **Usage**: Storing lists of "Online Users" where duplication is strictly forbidden.
- **Command**: `SADD online_users "user_1001"`

## 3. Implementation in CNIAP Enterprise

### Role 1: Hot-Path Authentication Cache
NMS must handle hundreds of RADIUS requests per second. Hitting PostgreSQL for every packet is too slow.
1.  **Rust Engine** checks Redis first: `GET session:{mac_address}`.
2.  **Hit**: Use cached Policy (VLAN, Speed Limit). Latency: < 1ms.
3.  **Miss**: Query Postgres -> Cache result in Redis (TTL 5 mins) -> Return.

### Role 2: TaskIQ Result Backend
When a background task (e.g., generate invoice) finishes, it stores the result in Redis.
- The **Frontend** can poll an endpoint which checks Redis for the task status ("Pending" -> "Success").

### Role 3: Volatile Accounting
Real-time bandwidth usage (Upload/Download bytes) needs to be updated every minute.
- Instead of `UPDATE users SET quota = quota - 1MB` in Postgres every second (which kills the disk), we decrement a counter in Redis.
- A **Sync Job** flush these counters to Postgres every 10 minutes (Write-Back Caching strategy).

## 4. Configuration Details (`docker-compose.yml`)
- **Image**: `redis:8.2-alpine` (Small footprint).
- **Persistence**: Volume mapped to `/data`.
- **Security**: Connected via `nms_network_dev` only. Password protected via `requirepass`.
