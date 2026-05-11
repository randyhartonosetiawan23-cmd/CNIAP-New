import asyncio
import json
import uuid
from datetime import datetime

import aio_pika


async def publish():
    user = "cniap_admin"
    pass_ = "dev_rabbitmq_secure_2026"
    host = "rabbitmq"
    port = 5672

    url = f"amqp://{user}:{pass_}@{host}:{port}/"
    connection = await aio_pika.connect_robust(url)

    async with connection:
        routing_key = "rust.policy.update"
        channel = await connection.channel()

        message = {
            "message_id": str(uuid.uuid4()),
            "source": "fastapi",
            "destination": "rust_engine",
            "message_type": "PolicyUpdateMessage",
            "timestamp": datetime.now().isoformat(),
            "payload": {
                "policy_version": 99,
                "rules": [
                    {
                        "id": 99,
                        "name": "Manual Test",
                        "priority": 1,
                        "action": "allow",
                        "mode": "enforce",
                        "conditions": [],
                    },
                ],
            },
        }

        await channel.default_exchange.publish(
            aio_pika.Message(
                body=json.dumps(message).encode(),
                delivery_mode=aio_pika.DeliveryMode.PERSISTENT,
            ),
            routing_key=routing_key,
        )
        print("Sent manual test message via aio-pika (5672)")

if __name__ == "__main__":
    asyncio.run(publish())
