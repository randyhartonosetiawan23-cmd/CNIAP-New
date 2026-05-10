import json
import asyncio
import uuid
import ssl
from datetime import datetime, UTC
import aio_pika

async def send_test_coa(queue_name, message_type, payload):
    # Setup SSL Context for RabbitMQ TLS
    ssl_context = ssl.create_default_context(
        cafile="/app/certs/rabbitmq/ca.crt"
    )
    ssl_context.load_cert_chain(
        certfile="/app/certs/rabbitmq/client.crt",
        keyfile="/app/certs/rabbitmq/client.key"
    )
    ssl_context.check_hostname = False
    ssl_context.verify_mode = ssl.CERT_REQUIRED

    # amqps://user:pass@host:port/
    url = f"amqps://cniap_admin:dev_rabbitmq_secure_2026@rabbitmq:5671/"
    
    connection = await aio_pika.connect_robust(
        url,
        ssl_context=ssl_context
    )
    
    async with connection:
        channel = await connection.channel()
        
        envelope = {
            "message_id": str(uuid.uuid4()),
            "source": "manual-sim",
            "destination": "go_engine",
            "message_type": message_type,
            "timestamp": datetime.now(tz=UTC).isoformat(),
            "payload": payload
        }
        
        exchange = await channel.declare_exchange('cniap.direct', aio_pika.ExchangeType.DIRECT, durable=True)
        
        await exchange.publish(
            aio_pika.Message(
                body=json.dumps(envelope).encode(),
                delivery_mode=aio_pika.DeliveryMode.PERSISTENT,
                message_id=envelope["message_id"],
                type=message_type
            ),
            routing_key=queue_name
        )
        print(f" [x] Sent to {queue_name}: {message_type}")

async def main():
    print("Executing simulation with SSL/TLS (URL format)...")
    
    # 1. Test Disconnect
    disconnect_payload = {
        "task_id": "test-pod-" + str(uuid.uuid4())[:8],
        "username": "dummy-user",
        "acct_session_id": "dummy-session-123",
        "nas_ip": "20.10.10.26",
        "secret": "Uredking1234"
    }

    # 2. Test Bandwidth (Generic CoA)
    bandwidth_payload = {
        "task_id": "test-coa-" + str(uuid.uuid4())[:8],
        "nas_ip": "20.10.10.26",
        "secret": "Uredking1234",
        "attributes": [
            {"id": 1, "value": "dummy-user", "data_type": "string"}, # User-Name
            {"id": 44, "value": "dummy-session-123", "data_type": "string"}, # Acct-Session-Id
            {"id": 26, "vendor_id": 14988, "vendor_type": 8, "value": "512k/512k", "data_type": "string"} # Mikrotik-Rate-Limit
        ]
    }

    await send_test_coa("go.coa.requests", "coa.disconnect", disconnect_payload)
    await send_test_coa("go.coa.generic", "coa.generic", bandwidth_payload)

if __name__ == "__main__":
    asyncio.run(main())
