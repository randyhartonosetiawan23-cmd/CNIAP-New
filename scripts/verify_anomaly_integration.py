
import asyncio
import json
import uuid
import os
import sys
from datetime import datetime, UTC

import aio_pika
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy import text

# Add backend to path to import models if needed, though raw SQL is safer for independent verify
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '../backend')))

import urllib.parse

def get_env_url(service):
    if service == "rabbitmq":
        user = os.getenv("RABBITMQ_USER", "guest")
        password = urllib.parse.quote(os.getenv("RABBITMQ_PASS", "guest"), safe="")
        host = os.getenv("RABBITMQ_HOST", "rabbitmq")
        port = os.getenv("RABBITMQ_PORT", "5672")
        vhost = os.getenv("RABBITMQ_VHOST", "/")
        if not vhost.startswith("/"): vhost = "/" + vhost
        return f"amqp://{user}:{password}@{host}:{port}{vhost}"
    
    if service == "postgres":
        user = os.getenv("POSTGRES_USER", "user")
        password = urllib.parse.quote(os.getenv("POSTGRES_PASSWORD", "password"), safe="")
        host = os.getenv("POSTGRES_SERVER", "db")
        port = os.getenv("POSTGRES_PORT", "5432")
        db = os.getenv("POSTGRES_DB", "db_cniap")
        return f"postgresql+asyncpg://{user}:{password}@{host}:{port}/{db}"

RABBITMQ_URL = get_env_url("rabbitmq")
DATABASE_URL = get_env_url("postgres")

TEST_EVENT_ID = str(uuid.uuid4())
TEST_EVENT = {
    "event_id": TEST_EVENT_ID,
    "anomaly_type": "RateBurstAnomaly",
    "src_ip": "10.0.99.99", # Distinct IP
    "description": "Integration Test Anomaly",
    "severity": 4, # HIGH
    "bytes": 5000000,
    "timestamp": datetime.now(UTC).isoformat()
}

async def publish_event():
    print(f"[*] Connecting to RabbitMQ: {RABBITMQ_URL}")
    connection = await aio_pika.connect_robust(RABBITMQ_URL)
    async with connection:
        channel = await connection.channel()
        exchange = await channel.declare_exchange("campus.events", aio_pika.ExchangeType.TOPIC, durable=True)
        
        message_body = json.dumps(TEST_EVENT).encode()
        message = aio_pika.Message(
            message_body,
            content_type="application/json",
            delivery_mode=aio_pika.DeliveryMode.PERSISTENT
        )
        
        routing_key = "rust.anomaly.detected"
        await exchange.publish(message, routing_key=routing_key)
        print(f"[+] Published event {TEST_EVENT_ID} to {routing_key}")

async def verify_persistence():
    print(f"[*] Connecting to Database: {DATABASE_URL}")
    engine = create_async_engine(DATABASE_URL)
    
    print("[*] Polling for anomaly event...")
    async with engine.connect() as conn:
        for i in range(10):
            result = await conn.execute(
                text("SELECT id, type, severity, description FROM anomaly_events WHERE raw_event_id = :eid"),
                {"eid": TEST_EVENT_ID}
            )
            row = result.fetchone()
            
            if row:
                print(f"[+] SUCCESS: Found event in DB!")
                print(f"    ID: {row.id}")
                print(f"    Type: {row.type}") # Should be RateBurstAnomaly
                print(f"    Severity: {row.severity}") # Should be high
                print(f"    Description: {row.description}")
                return True
            
            print(f"    Attempt {i+1}: Not found yet, waiting...")
            await asyncio.sleep(2)
            
    print("[-] FAILURE: Event not found after 20 seconds.")
    return False

async def main():
    try:
        await publish_event()
        success = await verify_persistence()
        if not success:
            sys.exit(1)
        print("\n[COMPLETE] Integration Verification PASSED")
    except Exception as e:
        print(f"\n[ERROR] Test failed: {e}")
        sys.exit(1)

if __name__ == "__main__":
    asyncio.run(main())
