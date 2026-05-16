import asyncio
import random
import sys
from datetime import datetime, timedelta, UTC
from sqlalchemy import text

# Add app to path
sys.path.append("/home/ict-sysadmin/cniap-project/backend")

from app.db.session import session_scope

async def seed_more_data(days=150):
    print(f"--- SEEDING {days} DAYS OF DATA ---")
    async with session_scope() as session:
        # Hapus data lama untuk user ini agar bersih
        await session.execute(text("DELETE FROM analytics_user_daily_usage WHERE username = 'admin_core'"))
        
        base_date = datetime.now(UTC).replace(hour=0, minute=0, second=0, microsecond=0)
        
        for i in range(days):
            usage_date = base_date - timedelta(days=i)
            
            # Pola: Weekend lebih rendah, Weekday lebih tinggi
            is_weekend = usage_date.weekday() >= 5
            multiplier = 0.4 if is_weekend else 1.0
            
            # Variasi harian
            daily_var = random.uniform(0.8, 1.2)
            
            # Data dalam bytes
            upload = int(random.randint(200, 800) * 1024 * 1024 * multiplier * daily_var)
            download = int(random.randint(1000, 4000) * 1024 * 1024 * multiplier * daily_var)
            sessions = random.randint(5, 15) if not is_weekend else random.randint(2, 6)
            
            # Insert
            await session.execute(
                text("""
                INSERT INTO analytics_user_daily_usage 
                (username, usage_date, total_upload_bytes, total_download_bytes, session_count, is_finalized, created_at)
                VALUES (:u, :d, :up, :down, :s, true, now())
                """),
                {"u": "admin_core", "d": usage_date, "up": upload, "down": download, "s": sessions}
            )
        
        await session.commit()
        print(f"Successfully seeded {days} days for admin_core.")

if __name__ == "__main__":
    asyncio.run(seed_more_data())
