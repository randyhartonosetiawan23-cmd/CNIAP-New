"""Check NATS stream info."""

import asyncio
import sys

sys.path.insert(0, "/app")

from app.core.nats import nats_manager


async def check():
    await nats_manager.connect()
    js = nats_manager.js

    # Get stream info
    try:
        info = await js.stream_info("TELEMETRY")
        print("Stream TELEMETRY config:")
        print(f"  Subjects: {info.config.subjects}")
        print(f"  Messages: {info.state.messages}")
    except Exception as e:
        print(f"Error getting stream info: {e}")

    await nats_manager.disconnect()


asyncio.run(check())
