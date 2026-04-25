import asyncio

from app.core.db import get_async_session
from app.domains.ai.ml.inference_service import ml_inference_service


async def main() -> None:
    async with get_async_session() as session:
        await ml_inference_service.load_models(session)


if __name__ == "__main__":
    asyncio.run(main())
