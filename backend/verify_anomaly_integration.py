import asyncio
import json
import os
import sys
import urllib.parse
import uuid
from datetime import UTC, datetime
from pathlib import Path

import aio_pika
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine

# Add backend to path to import models if needed, though raw SQL is safer for independent verify
sys.path.append(str(Path(__file__).parent / '../backend'))


def get_env_url(service):
    if service == "rabbitmq":
        user = os.getenv("RABBITMQ_USER", "guest")
        password = urllib.parse.quote(os.getenv("RABBITMQ_PASS", "guest"), safe="")
        host = os.getenv("RABBITMQ_HOST", "rabbitmq")
        port = os.getenv("RABBITMQ_PORT", "5672")
        vhost = os.getenv("RABBITMQ_VHOST", "/")
        if not vhost.startswith("/"):
            vhost = "/" + vhost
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
    print(f"[*] Connecting to RabbitMQ: {RABBITMQ_URL}")  # noqa: T201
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
        print(f"[+] Published event {TEST_EVENT_ID} to {routing_key}")  # noqa: T201

async def verify_persistence():
    print(f"[*] Connecting to Database: {DATABASE_URL}")  # noqa: T201
    engine = create_async_engine(DATABASE_URL)

    print("[*] Polling for anomaly event...")  # noqa: T201
    async with engine.connect() as conn:
        for i in range(10):
            result = await conn.execute(
                text("SELECT id, type, severity, description FROM anomaly_events WHERE raw_event_id = :eid"),
                {"eid": TEST_EVENT_ID}
            )
            row = result.fetchone()

            if row:
                print("[+] SUCCESS: Found event in DB!")  # noqa: T201
                print(f"    ID: {row.id}")  # noqa: T201
                print(f"    Type: {row.type}")  # noqa: T201
                print(f"    Severity: {row.severity}")  # noqa: T201
                print(f"    Description: {row.description}")  # noqa: T201
                return True

            print(f"    Attempt {i+1}: Not found yet, waiting...")  # noqa: T201
            await asyncio.sleep(2)

    print("[-] FAILURE: Event not found after 20 seconds.")  # noqa: T201
    return False

async def main():
    try:
        await publish_event()
        success = await verify_persistence()
        if not success:
            sys.exit(1)
        print("\n[COMPLETE] Integration Verification PASSED")  # noqa: T201
    except Exception as e:
        print(f"\n[ERROR] Test failed: {e}")  # noqa: T201
        sys.exit(1)

if __name__ == "__main__":
    asyncio.run(main())
