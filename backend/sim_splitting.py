import json
import asyncio
import uuid
import ssl
from datetime import datetime, UTC
import aio_pika

async def send_accounting_event(routing_key, payload):
    ssl_context = ssl.create_default_context(cafile="/app/certs/rabbitmq/ca.crt")
    ssl_context.load_cert_chain(certfile="/app/certs/rabbitmq/client.crt", keyfile="/app/certs/rabbitmq/client.key")
    ssl_context.check_hostname = False
    ssl_context.verify_mode = ssl.CERT_REQUIRED

    url = f"amqps://cniap_admin:dev_rabbitmq_secure_2026@rabbitmq:5671/"
    connection = await aio_pika.connect_robust(url, ssl_context=ssl_context)
    
    async with connection:
        channel = await connection.channel()
        exchange = await channel.declare_exchange('go.radius.accounting', aio_pika.ExchangeType.TOPIC, durable=True)
        
        await exchange.publish(
            aio_pika.Message(
                body=json.dumps(payload).encode(),
                delivery_mode=aio_pika.DeliveryMode.PERSISTENT,
                type=routing_key
            ),
            routing_key=routing_key
        )
        print(f" [x] Sent {routing_key} for {payload['username']} (session_count: {payload.get('session_count')})")

async def main():
    username = "sim-user-robust"
    nas_ip = "20.10.10.26" # MikroTik Anda
    
    print(f"--- SIMULASI FINAL V2: LOGIN DEVICE 1 ---")
    payload1 = {
        "username": username,
        "acct_session_id": "session-robust-001",
        "nas_ip": nas_ip,
        "framed_ip_address": "10.20.0.101",
        "calling_station_id": "AA:BB:CC:00:00:01",
        "acct_status_type": 1, # Start
        "Profile-Dynamic-Bandwidth-Split": "true",
        "session_count": 1 # lowercase and int
    }
    await send_accounting_event("accounting.start", payload1)
    
    await asyncio.sleep(2)
    
    print(f"\n--- SIMULASI FINAL V2: LOGIN DEVICE 2 ---")
    payload2 = {
        "username": username,
        "acct_session_id": "session-robust-002",
        "nas_ip": nas_ip,
        "framed_ip_address": "10.20.0.102",
        "calling_station_id": "AA:BB:CC:00:00:02",
        "acct_status_type": 1, # Start
        "Profile-Dynamic-Bandwidth-Split": "true",
        "session_count": 2
    }
    await send_accounting_event("accounting.start", payload2)

if __name__ == "__main__":
    asyncio.run(main())
