import redis
import os

# Fetch Redis credentials
REDIS_HOST = os.getenv("REDIS_HOST", "cniap-v2-cache-redis")
REDIS_PORT = int(os.getenv("REDIS_PORT", 6379))
REDIS_PASS = "dev_redis_pass_2025"
REDIS_DB_GO = 1

def main():
    print(f"Connecting to Redis at {REDIS_HOST}:{REDIS_PORT} (DB {REDIS_DB_GO})...")
    try:
        # Use SSL if needed? The logs showed SSL error earlier.
        # But maybe internal communication is plain?
        # Let's try plain first, then SSL.
        
        r = redis.Redis(
            host=REDIS_HOST,
            port=REDIS_PORT,
            password=REDIS_PASS,
            db=REDIS_DB_GO,
            decode_responses=True
        )
        
        keys = r.keys("nas:meta:*")
        print(f"Found {len(keys)} NAS meta keys.")
        for k in keys:
            val = r.hgetall(k)
            print(f"  {k}: {val}")
            
        lookup_keys = r.keys("nas:lookup:ip:*")
        print(f"Found {len(lookup_keys)} lookup keys.")
        for k in lookup_keys:
            print(f"  {k}: {r.get(k)}")

    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    main()
