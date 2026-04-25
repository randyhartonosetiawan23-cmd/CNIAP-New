import asyncio
import sys
import os

# Add parent directory to path to find app module
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.db.session import engine
from sqlalchemy import text

async def list_timescale():
    try:
        async with engine.begin() as conn:
            # Check for continuous aggregates
            try:
                res = await conn.execute(
                    text("SELECT view_name FROM timescaledb_information.continuous_aggregates"),
                )
                print("Continuous Aggregates found:")
                for row in res.fetchall():
                    print(f"- {row[0]}")
            except Exception as e:
                print(f"TimescaleDB information not available: {e}")
                
            # Check for hyperables
            try:
                res = await conn.execute(
                    text("SELECT hypertable_name FROM timescaledb_information.hypertables"),
                )
                print("\nHypertables found:")
                for row in res.fetchall():
                    print(f"- {row[0]}")
            except Exception as e:
                print(f"TimescaleDB hypertables info not available: {e}")

    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    asyncio.run(list_timescale())
