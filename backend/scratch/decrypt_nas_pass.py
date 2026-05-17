import asyncio
import sys

from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine

sys.path.append("/app")

from app.core.config import settings
from app.security.encryption import field_encryption


async def main():
    print("Decrypting NAS passwords for 20.10.10.26...")
    engine = create_async_engine(settings.sqlalchemy_database_uri)

    async with engine.connect() as conn:
        result = await conn.execute(text("SELECT nasname, snmp_version, snmp_security_name, snmp_auth_password, snmp_priv_password FROM nas WHERE nasname = '20.10.10.26'"))
        row = result.fetchone()

        if row:
            nasname, version, sec_name, auth_p, priv_p = row
            print(f"NAS: {nasname}")
            print(f"  SNMP Version: {version}")
            print(f"  Security Name: {sec_name}")
            print(f"  Encrypted Auth Pass: {auth_p}")
            print(f"  Decrypted Auth Pass: '{field_encryption.decrypt(auth_p)}'")
            print(f"  Encrypted Priv Pass: {priv_p}")
            print(f"  Decrypted Priv Pass: '{field_encryption.decrypt(priv_p)}'")
        else:
            print("NAS not found in DB.")

    await engine.dispose()

if __name__ == "__main__":
    asyncio.run(main())
