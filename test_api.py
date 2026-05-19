import asyncio
from httpx import AsyncClient

async def test():
    async with AsyncClient() as client:
        # We need a token. We can just use the internal API key on the internal endpoint.
        # Wait, the internal API key is for /health?
        # No, let's bypass auth by calling the function directly, or using test client.
        pass

if __name__ == "__main__":
    asyncio.run(test())
