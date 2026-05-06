import asyncio
import aio_pika
import json
import uuid
import ssl

async def main():
    # SSL context for RabbitMQ
    ssl_context = ssl.create_default_context()
    ssl_context.check_hostname = False
    ssl_context.verify_mode = ssl.CERT_NONE
    
    url = "amqps://cniap_admin:dev_rabbitmq_secure_2026@rabbitmq:5671/"
    
    connection = await aio_pika.connect_robust(
        url,
        ssl_context=ssl_context
    )
    
    async with connection:
        channel = await connection.channel()
        exchange = await channel.declare_exchange("go.radius.accounting", type="topic", durable=True)
        
        payload = {
            "acct_session_id": str(uuid.uuid4()),
            "username": "Ujicoba",
            "nas_ip": "20.10.10.26",
            "status_type": "Start",
            "status_type_str": "Start",
            "event_timestamp": "2026-05-06T11:00:00Z"
        }
        
        message = aio_pika.Message(
            body=json.dumps(payload).encode(),
            content_type="application/json"
        )
        
        await exchange.publish(message, routing_key="accounting.start")
        print("Published dummy accounting.start to RabbitMQ")

if __name__ == "__main__":
    asyncio.run(main())
