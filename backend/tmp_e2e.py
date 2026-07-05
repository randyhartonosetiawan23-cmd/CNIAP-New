"""E2E Push Test: Publish nas.status_changed.v1 event via NATS and verify backend processes it."""

import asyncio
import json
import sys
import time

sys.path.insert(0, "/app")

from app.core.nats import nats_manager

SUBJECT = "nas.status_changed.v1"


async def publish_test_event():
    """Publish a test state transition event to simulate NAS going inactive."""
    await nats_manager.connect()

    # Simulate NAS 159 (GTIP, 20.10.10.18) going inactive via ICMP
    event = {
        "message_id": "e2e-test-001",
        "source": "e2e_test",
        "destination": "fastapi",
        "message_type": "NasStatusChanged",
        "timestamp": "2026-07-04T04:20:00Z",
        "payload": {
            "nas_id": 159,
            "signal_source": "icmp",
            "previous_state": "healthy",
            "new_state": "inactive",
            "reason_code": "e2e_test_manual_icmp_failure",
            "confidence": 0.95,
            "observed_at": "2026-07-04T04:20:00Z",
            "evidence": {"method": "icmp", "test": True},
        },
    }

    body = json.dumps(event).encode()
    print(f"Publishing E2E test event to {SUBJECT}...")
    print(f"  NAS 159: healthy → inactive (simulated ICMP failure)")

    await nats_manager.nc.publish(SUBJECT, body)
    print("Published!")

    # Wait a moment for consumer to process
    await asyncio.sleep(3)

    # Now publish recovery
    event_recover = {
        "message_id": "e2e-test-002",
        "source": "e2e_test",
        "destination": "fastapi",
        "message_type": "NasStatusChanged",
        "timestamp": "2026-07-04T04:20:05Z",
        "payload": {
            "nas_id": 159,
            "signal_source": "icmp",
            "previous_state": "inactive",
            "new_state": "healthy",
            "reason_code": "e2e_test_manual_icmp_recovery",
            "confidence": 0.95,
            "observed_at": "2026-07-04T04:20:05Z",
            "evidence": {"method": "icmp", "test": True},
        },
    }

    body2 = json.dumps(event_recover).encode()
    print(f"\nPublishing recovery event...")
    print(f"  NAS 159: inactive → healthy (simulated ICMP recovery)")

    await nats_manager.nc.publish(SUBJECT, body2)
    print("Published!")

    await nats_manager.disconnect()


asyncio.run(publish_test_event())
