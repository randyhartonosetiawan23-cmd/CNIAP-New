# PostgreSQL & TimescaleDB: Hybrid Storage

## 1. What is PostgreSQL?
"The World's Most Advanced Open Source Relational Database."
- **ACID Compliant**: Guarantees transactions (Atomicity, Consistency, Isolation, Durability).
- **Extensible**: Supports JSONB, PostGIS, and (crucially for us) **TimescaleDB**.

## 2. What is TimescaleDB?
TimescaleDB is an extension that turns PostgreSQL into a **Time-Series Database**.
- **Hypertables**: It partitions large tables into smaller "chunks" based on time.
- **Performance**: Ingests millions of metrics per second without slowing down queries.
- **Retention**: Native support for "Drop chunks older than X days" (instant, unlike `DELETE FROM ...`).

## 3. Implementation in CNIAP Enterprise

### A. Core Data (Standard SQL)
The `users`, `plans`, and `transactions` tables use standard PostgreSQL features.
- **Foreign Keys**: Ensure integrity (Cannot have an Invoice without a User).
- **JSONB**: The `permissions` column in `Role` table stores flexible JSON data structure.
  ```sql
  -- Example JSONB Query
  SELECT * FROM roles WHERE permissions @> '{"dashboard_access": true}';
  ```

### B. Accounting Logs (TimescaleDB Hypertable)
The `radius_accounting` table grows enormously (millions of rows per month).
We convert it to a Hypertable:
```sql
SELECT create_hypertable('radius_accounting', 'acct_start_time');
```

**Benefits**:
1.  **Fast Ingestion**: Sequential disk writes optimized for time-series.
2.  **Compression**: Old chunks are compressed (90% space savings).
3.  **Continuous Aggregates**:
    - We create a "Materialized View" that pre-calculates "Daily Usage per User".
    - Querying "Top 10 Downloaders this Month" becomes instant, instead of scanning 10GB of logs.

## 4. Optimization Techniques Used
1.  **Indexing**: B-Tree indexes on `username` and `mac_address` for fast lookups.
2.  **Connection Pooling**: We use `SQLAlchemy` (Async Engine) in Python and `SQLx` pool in Rust to reuse connections, preventing TCP handshake overhead.
3.  **Vacuuming**: Auto-vacuum is tuned to prevent bloat in high-churn tables.
