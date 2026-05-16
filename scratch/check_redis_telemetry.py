import redis
import os
import json
import ssl

def check_redis():
    host = "127.0.0.1"
    port = 6379
    password = "dev_redis_pass_2025"
    
    # Try connecting with SSL first as per .env
    try:
        r = redis.Redis(
            host=host, 
            port=port, 
            password=password, 
            ssl=True, 
            ssl_cert_reqs=None, # Insecure for dev check
            decode_responses=True
        )
        keys = r.keys("telemetry:nas:*")
        print(f"Found {len(keys)} telemetry keys")
        for key in keys:
            val = r.get(key)
            # If get returns None, it might be a Hash
            if val is None:
                val = r.hgetall(key)
            print(f"Key: {key}")
            print(f"Value: {val}")
        
        flow_keys = r.keys("telemetry:nas:*:flows")
        print(f"Found {len(flow_keys)} flow keys")
        for key in flow_keys:
            val = r.hgetall(key)
            print(f"Key: {key}")
            print(f"Value: {val}")
    except Exception as e:
        print(f"Redis SSL connection failed: {e}")
        # Fallback to non-SSL
        try:
            r = redis.Redis(host=host, port=port, password=password, decode_responses=True)
            keys = r.keys("telemetry:nas:*")
            print(f"Found {len(keys)} telemetry keys (non-SSL fallback)")
            for key in keys:
                val = r.get(key)
                if val is None:
                    val = r.hgetall(key)
                print(f"Key: {key}")
                print(f"Value: {val}")
        except Exception as e2:
            print(f"Redis non-SSL connection failed: {e2}")

if __name__ == "__main__":
    check_redis()
