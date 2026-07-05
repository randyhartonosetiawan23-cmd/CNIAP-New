"""Fix NATS TELEMETRY stream to include nas.status_changed.v1 subject."""

import asyncio
import sys

sys.path.insert(0, "/app")

from app.core.nats import nats_manager


async def fix():
    await nats_manager.connect()
    js = nats_manager.js

    # Get current stream config
    info = await js.stream_info("TELEMETRY")
    current_subjects = info.config.subjects
    print(f"Current TELEMETRY subjects: {current_subjects}")

    # Check if nas.status_changed.v1 is already included
    target = "nas.status_changed.v1"
    if target in current_subjects:
        print(f"Subject '{target}' already in stream. No change needed.")
        await nats_manager.disconnect()
        return

    # Add the subject
    new_subjects = current_subjects + [target]
    print(f"Adding '{target}' to TELEMETRY stream")
    print(f"New subjects: {new_subjects}")

    from nats.js.api import StreamConfig, RetentionPolicy, StorageType

    config = StreamConfig(
        name="TELEMETRY",
        subjects=new_subjects,
        retention=RetentionPolicy.LIMITS,
        storage=StorageType.FILE,
        max_age=24 * 60 * 60,
        max_bytes=512 * 1024 * 1024,
    )

    await js.update_stream(config)
    print("Stream updated successfully!")

    # Verify
    info2 = await js.stream_info("TELEMETRY")
    print(f"Verified subjects: {info2.config.subjects}")

    await nats_manager.disconnect()


asyncio.run(fix())
