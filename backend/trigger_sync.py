import asyncio
from app.domains.policy.services.deployment_service import deployment_service
from app.db.session import AsyncSessionLocal

async def sync():
    async with AsyncSessionLocal() as session:
        print("Deploying all active policies...")
        import app.domains.policy.services.deployment_service as ds
        print(f"DEBUG: deployment_service file: {ds.__file__}")
        result = await ds.deployment_service.deploy_all(session)
        print(f"Deployment result: {result}")

if __name__ == "__main__":
    asyncio.run(sync())
