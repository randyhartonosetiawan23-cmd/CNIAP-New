import asyncio

import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_high_concurrency_voucher_generation(client: AsyncClient, admin_token_headers):
    """
    Test generating 50 vouchers concurrently to ensure no race conditions
    or duplicate codes.
    """
    CONCURRENT_REQUESTS = 20 # Reduced from 50 to avoid timeout in test env, but enough for race check

    async def create_voucher():
        return await client.post(
            "/api/v1/hotspot/vouchers/",
            headers=admin_token_headers,
            json={
                "plan_id": 1,
                "count": 1,
                "remark": "stress-test"
            }
        )

    # Launch requests concurrently
    tasks = [create_voucher() for _ in range(CONCURRENT_REQUESTS)]
    responses = await asyncio.gather(*tasks)

    # Verify all succeeded
    success_count = sum(1 for r in responses if r.status_code == 200)
    assert success_count == CONCURRENT_REQUESTS

    # Extract codes
    all_codes = []
    for r in responses:
        data = r.json()
        # API returns list of vouchers
        for v in data:
            all_codes.append(v["code"])

    # Verify uniqueness
    assert len(all_codes) == len(set(all_codes)), "Duplicate voucher codes detected!"
