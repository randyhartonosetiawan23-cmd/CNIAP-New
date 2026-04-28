import asyncio
import uuid
from pydantic import SecretStr
from app.domains.radius.services.radius_coa_service import radius_coa_service
from app.db.session import AsyncSessionLocal
from app.domains.radius.models.radius_models import Nas
from app.domains.topology.models.topology import Site, Rack, Room

from app.core.taskiq_broker import broker
from app.core.config import settings
from taskiq_aio_pika import AioPikaBroker

async def trigger_test_coa():
    print("--- Triggering Test CoA ---")
    
    # Override settings for host-based execution
    settings.RABBITMQ_HOST = "127.0.0.1"
    settings.RABBITMQ_PORT = 5672
    settings.RABBITMQ_USE_SSL = False
    
    # Re-create broker with host URL
    import app.core.taskiq_broker
    new_broker = AioPikaBroker(
        url=settings.rabbitmq_url,
        declare_exchange=True,
    )
    app.core.taskiq_broker.broker = new_broker
    
    # Re-init broker connection for the script
    await new_broker.startup()
    
    nas_ip = "10.200.0.1" 
    secret = SecretStr("Sejak2009@cniap#radius")
    username = "00:11:22:33:44:55"
    
    async with AsyncSessionLocal() as session:
        # Test bandwidth change
        ok = await radius_coa_service.change_bandwidth(
            nas_ip=nas_ip,
            secret=secret,
            username=username,
            max_down_kbps=10240, # 10Mbps
            max_up_kbps=5120,    # 5Mbps
            session=session
        )
        
        if ok:
            print("[OK] CoA request published to RabbitMQ")
        else:
            print("[FAIL] Failed to publish CoA request")
        
        await session.commit()
    
    await new_broker.shutdown()
    print("Done.")

if __name__ == "__main__":
    asyncio.run(trigger_test_coa())
