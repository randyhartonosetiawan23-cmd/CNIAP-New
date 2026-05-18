import asyncio
import aiohttp
import json

async def check_user(username, password):
    async with aiohttp.ClientSession() as session:
        url = 'http://127.0.0.1:8000/api/v1/public/portal/user/check'
        payload = {"username": username, "password": password}
        try:
            async with session.post(url, json=payload, headers={'Content-Type': 'application/json'}) as resp:
                print(f"Status: {resp.status}")
                text = await resp.text()
                print(f"Response: {text}")
        except Exception as e:
            print(f"Error: {e}")

asyncio.run(check_user("ujicoba", "ujicoba"))
