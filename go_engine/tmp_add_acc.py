"""Add accessor methods to Go cache and NATS packages."""

from pathlib import Path

# 1. Add GetRedis() to cache client
cache_path = Path("/app/internal/cache/redis.go")
content = cache_path.read_text()

if "GetRedis" not in content:
    # Add method before closing brace of Client
    old = """// HGetAll retrieves all fields of a hash key."""
    new = """// GetRedis returns the underlying redis.Client for direct access.
func (c *Client) GetRedis() *redis.Client {
\treturn c.rdb
}

// HGetAll retrieves all fields of a hash key."""
    content = content.replace(old, new)
    cache_path.write_text(content)
    print("GetRedis() added to cache client")
else:
    print("GetRedis() already exists")

# 2. Add GetConn() to NatsPublisher
nats_path = Path("/app/internal/queue/nats.go")
content = nats_path.read_text()

if "GetConn" not in content:
    old = """// Close closes the NATS connection"""
    new = """// GetConn returns the underlying NATS connection for direct access.
func (p *NatsPublisher) GetConn() *nats.Conn {
\treturn p.nc
}

// Close closes the NATS connection"""
    content = content.replace(old, new)
    nats_path.write_text(content)
    print("GetConn() added to NatsPublisher")
else:
    print("GetConn() already exists")
