"""Wire nas_status_consumer into background_services.py."""

from pathlib import Path

bg_path = Path("/app/app/core/background_services.py")
content = bg_path.read_text()

if "nas_status_consumer" in content:
    print("nas_status_consumer already wired, skipping")
    exit(0)

# Add import and startup after nats_telemetry_consumer section
# Find: "# 8. Start NATS Telemetry Consumer"
old_block = """            # 8. Start NATS Telemetry Consumer (telemetry.nas.>)
            try:
                from app.domains.observability.services.nats_telemetry_consumer import (
                    nats_telemetry_consumer,
                )

                await nats_telemetry_consumer.start()
                logger.info("background_services.nats_telemetry_consumer.started")
            except Exception as e:
                logger.exception(
                    "background_services.nats_telemetry_consumer.failed",
                    error=str(e),
                )

            self._started = True"""

new_block = """            # 8. Start NATS Telemetry Consumer (telemetry.nas.>)
            try:
                from app.domains.observability.services.nats_telemetry_consumer import (
                    nats_telemetry_consumer,
                )

                await nats_telemetry_consumer.start()
                logger.info("background_services.nats_telemetry_consumer.started")
            except Exception as e:
                logger.exception(
                    "background_services.nats_telemetry_consumer.failed",
                    error=str(e),
                )

            # 9. Start NAS Status Change Consumer (nas.status_changed.v1 - Phase 2 push)
            try:
                from app.domains.observability.services.nas_status_consumer import (
                    nas_status_consumer,
                )

                await nas_status_consumer.start()
                logger.info("background_services.nas_status_consumer.started")
            except Exception as e:
                logger.exception(
                    "background_services.nas_status_consumer.failed",
                    error=str(e),
                )

            self._started = True"""

if old_block in content:
    content = content.replace(old_block, new_block)
    bg_path.write_text(content)
    print("nas_status_consumer wired into startup!")
else:
    print("ERROR: Could not find startup block")
    exit(1)

# Also wire the stop
old_stop = """            # 8. Stop NATS Telemetry Consumer"""

new_stop = """            # 8. Stop NAS Status Change Consumer
            try:
                from app.domains.observability.services.nas_status_consumer import (
                    nas_status_consumer,
                )
                await nas_status_consumer.stop()
                logger.info("background_services.nas_status_consumer.stopped")
            except Exception as e:
                logger.exception(
                    "background_services.nas_status_consumer.stop_failed",
                    error=str(e),
                )

            # 9. Stop NATS Telemetry Consumer"""

if old_stop in content:
    content = content.replace(old_stop, new_stop, 1)
    bg_path.write_text(content)
    print("nas_status_consumer wired into shutdown!")
else:
    print("WARN: Could not find shutdown block (may already be wired)")
