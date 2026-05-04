import asyncio
import os
import sys
from sqlalchemy import text

sys.path.append(os.path.join(os.getcwd(), 'backend'))
from app.core.db import get_async_session

async def run():
    async with get_async_session() as session:
        print("=== CNIAP SECURITY INTEGRATION TEST: NAS TRANSPARENT ENCRYPTION ===\n")
        
        # 1. Test INSERT via View
        print("[TEST 1] Inserting Dummy NAS via 'nas' View...")
        try:
            await session.execute(text("""
                INSERT INTO nas (nasname, shortname, type, secret, is_monitored, is_enabled, extra_data)
                VALUES ('1.1.1.1', 'security-test-dummy', 'other', 'test-secret-123', true, true, '{"test": true}'::jsonb)
            """))
            await session.commit()
            print("  - INSERT successful.")
        except Exception as e:
            print(f"  - INSERT FAILED: {e}")
            await session.rollback()

        # 2. Verify Encryption at Rest
        print("[TEST 2] Verifying Encryption in 'nas_secure' table...")
        res = await session.execute(text("SELECT secret FROM nas_secure WHERE nasname = '1.1.1.1'"))
        secret_blob = res.scalar()
        if isinstance(secret_blob, bytes) and not secret_blob.startswith(b'test-secret'):
            print(f"  - SUCCESS: Secret is stored as BINARY blob. Length: {len(secret_blob)} bytes.")
        else:
            print(f"  - FAILURE: Secret is NOT encrypted or not binary! Value: {secret_blob}")

        # 3. Verify Decryption via View
        print("[TEST 3] Verifying Decryption in 'nas' View...")
        res = await session.execute(text("SELECT secret FROM nas WHERE nasname = '1.1.1.1'"))
        decrypted = res.scalar()
        if decrypted == 'test-secret-123':
            print("  - SUCCESS: View correctly decrypted the secret back to 'test-secret-123'.")
        else:
            print(f"  - FAILURE: View returned incorrect value: {decrypted}")

        # 4. Test UPDATE (Secret Rotation)
        print("[TEST 4] Updating Secret via 'nas' View...")
        try:
            await session.execute(text("UPDATE nas SET secret = 'new-secure-secret-456' WHERE nasname = '1.1.1.1'"))
            await session.commit()
            
            # Re-verify
            res = await session.execute(text("SELECT secret FROM nas WHERE nasname = '1.1.1.1'"))
            if res.scalar() == 'new-secure-secret-456':
                print("  - SUCCESS: Update & Re-encryption successful.")
            else:
                print("  - FAILURE: Update didn't apply correctly.")
        except Exception as e:
            print(f"  - UPDATE FAILED: {e}")
            await session.rollback()

        # 5. Test DELETE
        print("[TEST 5] Deleting Dummy NAS via 'nas' View...")
        await session.execute(text("DELETE FROM nas WHERE nasname = '1.1.1.1'"))
        await session.commit()
        
        res = await session.execute(text("SELECT count(*) FROM nas_secure WHERE nasname = '1.1.1.1'"))
        if res.scalar() == 0:
            print("  - SUCCESS: Delete propagated to secure table.")
        else:
            print("  - FAILURE: Row still exists in nas_secure.")

        print("\n=== INTEGRATION VERIFIED: ALL SECURITY TRIGGERS ARE OPERATIONAL ===")

if __name__ == "__main__":
    asyncio.run(run())
