"""Add GetRedis() to cache client."""

from pathlib import Path

p = Path("/home/ict-sysadmin/cniap-project/go_engine/internal/cache/redis.go")
c = p.read_text()

if "GetRedis" in c:
    print("GetRedis() already exists, skipping")
else:
    marker = "// HGetAll retrieves all fields and values from a Redis hash"
    insert = "// GetRedis returns the underlying redis.Client for direct access.\nfunc (c *Client) GetRedis() *redis.Client {\n\treturn c.rdb\n}\n\n"
    c = c.replace(marker, insert + marker, 1)
    p.write_text(c)
    print("GetRedis() added to cache client")
