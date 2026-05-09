import asyncio
import os
import redis.asyncio as redis
from dotenv import load_dotenv

async def check_redis():
    load_dotenv("backend/.env")
    host = os.getenv("REDIS_HOST", "localhost")
    port = int(os.getenv("REDIS_PORT", 6379))
    password = os.getenv("REDIS_PASSWORD")
    
    print(f"Connecting to Redis at {host}:{port}...")
    client = redis.Redis(host=host, port=port, password=password, decode_responses=True)
    
    try:
        keys = await client.keys("telemetry:nas:*:state")
        print(f"Found {len(keys)} telemetry keys.")
        for key in keys[:5]:
            data = await client.hgetall(key)
            print(f"Key: {key}, Data: {data}")
            
        meta_keys = await client.keys("nas:meta:*")
        print(f"Found {len(meta_keys)} metadata keys.")
        for key in meta_keys[:5]:
            data = await client.hgetall(key)
            print(f"Key: {key}, Data: {data}")
            
    finally:
        await client.close()

if __name__ == "__main__":
    asyncio.run(check_redis())
