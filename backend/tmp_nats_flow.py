"""Check NATS JetStream state for nas.status_changed.v1."""

import asyncio
import sys

sys.path.insert(0, "/app")

from app.core.nats import nats_manager


async def check():
    await nats_manager.connect()
    js = nats_manager.js

    # Get stream info
    info = await js.stream_info("TELEMETRY")
    print(f"Stream TELEMETRY:")
    print(f"  Subjects: {info.config.subjects}")
    print(f"  Messages: {info.state.messages}")
    print(f"  Bytes: {info.state.bytes}")
    print(f"  First_seq: {info.state.first_seq}")
    print(f"  Last_seq: {info.state.last_seq}")

    # Check consumer info
    try:
        consumer = await js.consumer_info("TELEMETRY", "backend_nas_status_processor")
        print(f"\nConsumer backend_nas_status_processor:")
        print(f"  Config deliver_policy: {consumer.config.deliver_policy}")
        print(f"  Delivered stream_seq: {consumer.delivered.stream_seq}")
        print(f"  Ack_floor stream_seq: {consumer.ack_floor.stream_seq}")
        print(f"  Num_pending: {consumer.num_pending}")
        print(f"  Num_delivered: {consumer.num_delivered}")
    except Exception as e:
        print(f"Consumer info error: {e}")

    # Try publishing a test message via JetStream (not Core NATS)
    import json

    test_event = {
        "message_id": "js-test-001",
        "source": "js_test",
        "destination": "fastapi",
        "message_type": "NasStatusChanged",
        "timestamp": "2026-07-04T04:22:00Z",
        "payload": {
            "nas_id": 84,
            "signal_source": "icmp",
            "previous_state": "healthy",
            "new_state": "inactive",
            "reason_code": "js_e2e_test",
            "confidence": 0.95,
            "observed_at": "2026-07-04T04:22:00Z",
            "evidence": {"method": "icmp", "test": True},
        },
    }

    body = json.dumps(test_event).encode()
    ack = await js.publish("nas.status_changed.v1", body)
    print(f"\nPublished via JetStream: seq={ack.seq}, domain={ack.domain}")

    # Wait and check again
    await asyncio.sleep(2)

    info2 = await js.stream_info("TELEMETRY")
    print(f"\nAfter publish:")
    print(f"  Messages: {info2.state.messages}")
    print(f"  Last_seq: {info2.state.last_seq}")

    consumer2 = await js.consumer_info("TELEMETRY", "backend_nas_status_processor")
    print(f"  Consumer num_pending: {consumer2.num_pending}")
    print(f"  Consumer delivered: {consumer2.delivered.stream_seq}")

    await nats_manager.disconnect()


asyncio.run(check())
