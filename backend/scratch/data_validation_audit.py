import asyncio
import sys
import os

# Add parent directory to path to find app module
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.db.session import engine
from sqlalchemy import text

async def validate_data():
    print("--- Data Integrity Validation ---")
    
    async with engine.begin() as conn:
        # 1. Check for duplicate usernames in admin_users
        res = await conn.execute(text("""
            SELECT username, COUNT(*) FROM admin_users
            GROUP BY username HAVING COUNT(*) > 1
        """))
        dupes = res.fetchall()
        if dupes:
            print(f"  [ERROR] Duplicate usernames found: {dupes}")
        else:
            print("  [OK] No duplicate usernames in admin_users.")
            
        # 2. Check for duplicate emails in admin_users
        res = await conn.execute(text("""
            SELECT email, COUNT(*) FROM admin_users
            GROUP BY email HAVING COUNT(*) > 1
        """))
        dupes = res.fetchall()
        if dupes:
            print(f"  [ERROR] Duplicate emails found: {dupes}")
        else:
            print("  [OK] No duplicate emails in admin_users.")

        # 3. Check for invalid MAC addresses in access_devices
        try:
            res = await conn.execute(text("""
                SELECT mac_address FROM access_devices
                WHERE mac_address !~ '^([0-9A-Fa-f]{2}[:]){5}([0-9A-Fa-f]{2})$'
            """))
            invalid_macs = res.fetchall()
            if invalid_macs:
                print(f"  [ERROR] Invalid MAC addresses found: {len(invalid_macs)}")
            else:
                print("  [OK] All MAC addresses in access_devices are valid.")
        except Exception:
            pass

    print("\nData validation completed.")

if __name__ == "__main__":
    asyncio.run(validate_data())
