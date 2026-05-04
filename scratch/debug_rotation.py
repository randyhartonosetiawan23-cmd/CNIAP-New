import asyncio
import os
import sys
from sqlalchemy import text

sys.path.append(os.path.join(os.getcwd(), 'backend'))
from app.core.db import get_async_session

async def run():
    async with get_async_session() as session:
        print("=== DEBUGGING SECRET ROTATION (FIXED) ===")
        
        # 1. Insert with required fields
        try:
            await session.execute(text("""
                INSERT INTO nas (nasname, shortname, type, secret, is_monitored, is_enabled) 
                VALUES ('2.2.2.2', 'rotation-test', 'other', 'secret-a', true, true)
            """))
            await session.commit()
        except Exception as e:
            print(f"Insert failed: {e}")
            await session.rollback()
            return
        
        # Get initial blob
        res = await session.execute(text("SELECT secret FROM nas_secure WHERE nasname = '2.2.2.2'"))
        blob_a = res.scalar()
        print(f"Initial Blob Length: {len(blob_a)}")
        
        # 2. Update
        print("Updating secret to 'secret-b'...")
        await session.execute(text("UPDATE nas SET secret = 'secret-b' WHERE nasname = '2.2.2.2'"))
        await session.commit()
        
        # Get updated blob
        res = await session.execute(text("SELECT secret FROM nas_secure WHERE nasname = '2.2.2.2'"))
        blob_b = res.scalar()
        print(f"Updated Blob Length: {len(blob_b)}")
        
        # Check equality of blobs
        if blob_a == blob_b:
            print("FAILURE: Blobs are identical. Trigger did not re-encrypt.")
        else:
            print("SUCCESS: Blobs are different. Trigger re-encrypted.")
            
        # Verify decryption
        res = await session.execute(text("SELECT secret FROM nas WHERE nasname = '2.2.2.2'"))
        dec = res.scalar()
        print(f"Decrypted Value: {dec}")

        # Cleanup
        await session.execute(text("DELETE FROM nas_secure WHERE nasname = '2.2.2.2'"))
        await session.commit()

if __name__ == "__main__":
    asyncio.run(run())
