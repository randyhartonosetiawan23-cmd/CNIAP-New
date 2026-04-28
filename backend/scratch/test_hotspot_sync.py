import asyncio
from app.domains.hotspot.services.hotspot_service import hotspot_service, OAuthProvider
from app.domains.radius.models.radius_models import Nas, NetworkEndpoint, RadCheck, RadUserGroup
from app.domains.topology.models.topology import Site, Room, Rack, TopologyLink
from app.core.db import get_async_session
from sqlalchemy import text

async def test_sync():
    async with get_async_session() as session:
        # 1. Create a test identity
        email = "test.user@politala.ac.id"
        print(f"Creating identity for {email}")
        identity = await hotspot_service.create_identity(
            session,
            provider=OAuthProvider.GOOGLE,
            provider_user_id="google_test_123",
            email=email,
            email_verified=True,
        )
        print(f"Identity created: {identity.username}")
        
        # 2. Register a device
        mac = "00:11:22:33:44:55"
        print(f"Registering device {mac}")
        device = await hotspot_service.register_device(
            session,
            oauth_identity_id=identity.id,
            mac_address=mac,
            device_name="Test Phone"
        )
        print(f"Device registered: {device.mac_address}")
        
        # 3. Verify RADIUS tables
        print("\nChecking RADIUS tables for MAC...")
        res = await session.execute(text(f"SELECT * FROM radcheck WHERE username = '{mac}'"))
        checks = res.all()
        print(f"RadCheck: {checks}")
        
        res = await session.execute(text(f"SELECT * FROM radusergroup WHERE username = '{mac}'"))
        groups = res.all()
        print(f"RadUserGroup: {groups}")
        
        # 4. Remove device and verify cleanup
        print(f"\nRemoving device {mac}")
        await hotspot_service.remove_device(session, device.id)
        
        res = await session.execute(text(f"SELECT * FROM radcheck WHERE username = '{mac}'"))
        checks = res.all()
        print(f"RadCheck after removal: {checks}")
        
        res = await session.execute(text(f"SELECT * FROM radusergroup WHERE username = '{mac}'"))
        groups = res.all()
        print(f"RadUserGroup after removal: {groups}")

if __name__ == "__main__":
    asyncio.run(test_sync())
