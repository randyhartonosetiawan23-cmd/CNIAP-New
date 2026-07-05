"""Fix NATS TELEMETRY stream subjects to include nas.status_changed.v1."""

from pathlib import Path

nats_path = Path("/home/ict-sysadmin/cniap-project/backend/app/core/nats.py")
content = nats_path.read_text()

# Fix 1: Add nas.status_changed.v1 to ensure_stream subjects
old = """                await self.ensure_stream(
                    "TELEMETRY",
                    ["telemetry.>"],
                    max_age=24 * 60 * 60,
                    max_bytes=512 * 1024 * 1024,
                )"""

new = """                await self.ensure_stream(
                    "TELEMETRY",
                    ["telemetry.>", "nas.status_changed.v1"],
                    max_age=24 * 60 * 60,
                    max_bytes=512 * 1024 * 1024,
                )"""

if old in content:
    content = content.replace(old, new)
    nats_path.write_text(content)
    print("FIXED: nats.py ensure_stream subjects now include nas.status_changed.v1")
else:
    print("ERROR: Could not find ensure_stream call")
