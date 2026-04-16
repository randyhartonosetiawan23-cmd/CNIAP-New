import asyncio

import redis.asyncio as redis


async def main() -> None:
    try:
        r = redis.Redis(host='localhost', port=6380, db=0, decode_responses=True)
        await r.ping()  # type: ignore
        await r.close()
    except Exception:  # noqa: S110
        pass

if __name__ == "__main__":
    asyncio.run(main())
