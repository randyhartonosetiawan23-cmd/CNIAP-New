import asyncio

# ruff: noqa: PTH109, S110
import os
import sys

# Add project root to sys.path
sys.path.append(os.getcwd())

from app.db.session import AsyncSessionLocal
from app.domains.radius.models.radius_models import RadAcct
from sqlalchemy import func, select


async def check_radius_accounting() -> None:
    try:
        async with AsyncSessionLocal() as s:
            await s.scalar(select(func.count()).select_from(RadAcct))
    except Exception:
        pass


if __name__ == "__main__":
    asyncio.run(check_radius_accounting())
