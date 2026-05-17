import asyncio
import sys

sys.path.append("/app")

from app.core.cache import cache
from app.core.config import settings
import redis

async def inspect_db(db_index):
    print(f"\n--- INSPECTING DB {db_index} ---")
    
    # Reuse SSL parameters
    ssl_params = {}
    if settings.REDIS_SSL:
        import ssl
        cert_dir = settings.REDIS_CERT_DIR
        ssl_params = {
            "ssl_certfile": f"{cert_dir}/client.crt",
            "ssl_keyfile": f"{cert_dir}/client.key",
            "ssl_ca_certs": f"{cert_dir}/ca.crt",
            "ssl_cert_reqs": ssl.CERT_REQUIRED,
            "ssl_check_hostname": False,
        }

    base_url = str(settings.redis_uri).rsplit("/", 1)[0]
    target_url = f"{base_url}/{db_index}"
    
    client = redis.from_url(
        target_url,
        encoding="utf-8",
        decode_responses=True,
        **ssl_params,
    )
    
    try:
        keys = client.keys("*")
        print(f"Found {len(keys)} keys in DB {db_index}")
        for key in sorted(keys):
            k_type = client.type(key)
            print(f"  Key: {key} | Type: {k_type}")
            if k_type == "string":
                val = client.get(key)
                print(f"    Value: {val}")
            elif k_type == "hash":
                val = client.hgetall(key)
                print(f"    Value: {val}")
    except Exception as e:
        print(f"Error querying DB {db_index}: {e}")
    finally:
        client.close()

async def main():
    await cache.init_cache()
    await inspect_db(0)
    await inspect_db(1)
    await inspect_db(2)
    await cache.close()

if __name__ == "__main__":
    asyncio.run(main())
