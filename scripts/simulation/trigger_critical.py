import asyncio
import json
import uuid
import sys
import contextlib
import os
from datetime import datetime, UTC

import aio_pika

# Import backend modules to use the correct settings
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '../../')))
from app.core.config import settings
from app.core.rabbitmq import get_rabbitmq_ssl_context

async def trigger_critical_anomaly():
    print("🚨 Triggering CRITICAL Anomaly to force XDP Block...")
    ssl_context = get_rabbitmq_ssl_context()
    connection = await aio_pika.connect_robust(settings.rabbitmq_url, ssl_context=ssl_context)
    async with connection:
        channel = await connection.channel()
        exchange = await channel.declare_exchange("campus.events", type=aio_pika.ExchangeType.TOPIC, durable=True)
        
        # This specific payload pattern forces Forensic Engine to return AUTO_BLOCK
        payload = {
            "event_id": str(uuid.uuid4()),
            "anomaly_type": "Data Exfiltration (Volume Burst) [SIMULATED]",
            "src_ip": "10.200.0.99",
            "description": "Massive outbound traffic spike. 5GB transferred in 10s.",
            "severity": 4,  # Critical
            "bytes": 5000000000,
            "timestamp": datetime.now(UTC).isoformat()
        }
        
        message = aio_pika.Message(
            body=json.dumps(payload).encode(),
            delivery_mode=aio_pika.DeliveryMode.PERSISTENT
        )
        await exchange.publish(message, routing_key="rust.anomaly.detected")
        print("✅ CRITICAL Payload dispatched. Watch go-engine logs for XDP Block.")

if __name__ == "__main__":
    asyncio.run(trigger_critical_anomaly())
