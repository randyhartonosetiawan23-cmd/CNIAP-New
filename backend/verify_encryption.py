# ruff: noqa: T201,S106,I001,F401
import asyncio
from app.core.db import async_session_factory
from app.domains.topology.models.credential_model import DeviceCredential
from app.security.encryption import field_encryption
from sqlalchemy import text


async def verify_encryption() -> None:
    print("--- Verifying DeviceCredential Encryption ---")
    async with async_session_factory() as session:
        # 1. Create a mock credential
        cred = DeviceCredential(
            name="Test Verification Cred",
            username="admin",
            password_enc="super-secret-password",
            protocol="ssh",
        )
        session.add(cred)
        await session.commit()
        await session.refresh(cred)

        print(f"Created Credential ID: {cred.id}")
        print(f"Password in model (decrypted): {cred.password_enc}")

        # 2. Check raw database value
        result = await session.execute(
            text("SELECT password_enc FROM device_credentials WHERE id = :id"),
            {"id": cred.id},
        )
        raw_password = result.scalar()
        print(f"Raw Password in DB: {raw_password}")

        if raw_password and raw_password.startswith("enc:"):
            print("✅ SUCCESS: Password is encrypted in database with 'enc:' prefix.")
        else:
            print("❌ FAILURE: Password is NOT encrypted in database.")

        # 3. Cleanup
        await session.delete(cred)
        await session.commit()
        print("Test data cleaned up.")


if __name__ == "__main__":
    asyncio.run(verify_encryption())
