import redis
import json

r = redis.Redis(host='localhost', port=6379, db=2) # settings.REDIS_DB_GO is 2

keys = r.keys("telemetry:nas:*:state")
print(f"Found {len(keys)} telemetry keys")

for key in keys:
    data = r.get(key)
    if data:
        try:
            val = json.loads(data)
            # Find v3 targets (we might need to cross-ref with DB, but let's just dump first few)
            print(f"Key: {key.decode()}, Data: {val}")
        except:
            print(f"Key: {key.decode()}, Data (Raw): {data}")
