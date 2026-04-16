import asyncio
import json
import uuid
import sys
import contextlib
import os
from datetime import datetime, UTC

# Inject required environment variables for Pydantic Settings
os.environ.setdefault("ENVIRONMENT", "development")
os.environ.setdefault("SECRET_KEY", "mock_secret_key_for_testing_purposes_only")
os.environ.setdefault("FIRST_SUPERUSER_EMAIL", "admin@campus.nms")
os.environ.setdefault("FIRST_SUPERUSER_PASSWORD", "admin")
os.environ.setdefault("FIRST_SUPERUSER_USERNAME", "admin")
os.environ.setdefault("POSTGRES_SERVER", "localhost")
os.environ.setdefault("POSTGRES_USER", "postgres")
os.environ.setdefault("POSTGRES_PASSWORD", "postgres")
os.environ.setdefault("POSTGRES_DB", "cniap_db")
os.environ.setdefault("REDIS_HOST", "localhost")
os.environ.setdefault("RABBITMQ_HOST", "localhost")
os.environ.setdefault("RABBITMQ_USER", "guest")
os.environ.setdefault("RABBITMQ_PASSWORD", "guest")
os.environ.setdefault("RADIUS_SECRET", "super_secret_radius_key_for_testing")

import aio_pika

# Import backend modules
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '../../backend')))

from app.core.config import settings
from app.domains.ai.services.anomaly_consumer import AnomalyConsumer
from app.core.db import get_async_session

# Ensure XDP is enabled for the test
settings.GO_ENGINE_XDP_ENABLED = True

async def mock_go_engine_xdp_consumer(rabbitmq_url: str):
    """
    Mocks the Go Engine that listens for XDP block commands.
    """
    print("🛡️ [Mock Go Engine] Connecting to RabbitMQ...")
    try:
        connection = await aio_pika.connect_robust(rabbitmq_url)
        async with connection:
            channel = await connection.channel()

            queue_name = "go.xdp.block_ip"
            queue = await channel.declare_queue(queue_name, durable=True)
            
            print("🛡️ [Mock Go Engine] Listening for XDP block commands on queue: go.xdp.block_ip")
            
            async with queue.iterator() as queue_iter:
                try:
                    async with asyncio.timeout(10.0):
                        async for message in queue_iter:
                            async with message.process():
                                payload = json.loads(message.body)
                                print(f"✅ [Mock Go Engine] RECEIVED BLOCK COMMAND: {payload}")
                                return payload
                except asyncio.TimeoutError:
                    print("❌ [Mock Go Engine] Timed out waiting for XDP block command.")
                    return None
    except Exception as e:
        print(f"❌ [Mock Go Engine] Connection Error: {e}")

async def simulate_rust_anomaly(rabbitmq_url: str, target_ip: str):
    """
    Mocks the Rust Engine detecting an anomaly.
    """
    print("🚨 [Mock Rust Engine] Connecting to RabbitMQ...")
    try:
        connection = await aio_pika.connect_robust(rabbitmq_url)
        async with connection:
            channel = await connection.channel()
            exchange = await channel.declare_exchange("campus.events", type=aio_pika.ExchangeType.TOPIC, durable=True)
            
            anomaly_payload = {
                "event_id": str(uuid.uuid4()),
                "anomaly_type": "Data Exfiltration (Volume Burst) [SIMULATED]",
                "src_ip": target_ip,
                "description": "Detected 500MB outbound within 2 seconds. Suspected Exfiltration.",
                "severity": 4,
                "bytes": 500000000,
                "timestamp": datetime.now(UTC).isoformat()
            }
            
            message = aio_pika.Message(
                body=json.dumps(anomaly_payload).encode(),
                delivery_mode=aio_pika.DeliveryMode.PERSISTENT
            )
            await exchange.publish(message, routing_key="rust.anomaly.detected")
            print(f"🚨 [Mock Rust Engine] PUBLISHED Anomaly Event for IP: {target_ip}")
    except Exception as e:
        print(f"❌ [Mock Rust Engine] Failed to publish err: {e}")

async def run_e2e_test():
    """Main E2E test flow."""
    print("\n" + "="*60)
    print("🚀 STARTING 3-PLANE E2E AUTOMATED BLOCK SIMULATION")
    print("="*60)
    
    target_ip = "192.168.100.42"
    rabbitmq_url = settings.rabbitmq_url
    print(f"🔗 Using RabbitMQ at: {rabbitmq_url}")

    try:
        # Start Backend Consumer in background
        print("⚙️ [Python FastAPI] Starting AnomalyConsumer logic...")
        consumer = AnomalyConsumer()
        # Ensure it connects correctly without ssl if it's localhost
        if "localhost" in consumer.url:
            import types
            async def patched_consume_loop(self):
                while self._is_running:
                    try:
                        print("⚙️ [Python FastAPI] Connecting to RabbitMQ...")
                        connection = await aio_pika.connect_robust(self.url)
                        async with connection:
                            channel = await connection.channel()
                            exchange = await channel.declare_exchange(self.exchange_name, type=aio_pika.ExchangeType.TOPIC, durable=True)
                            queue = await channel.declare_queue(self.queue_name, durable=True)
                            await queue.bind(exchange, routing_key=self.routing_key)
                            print(f"⚙️ [Python FastAPI] Bound to queue {self.queue_name}")
                            async with queue.iterator() as queue_iter:
                                async for message in queue_iter:
                                    async with message.process():
                                        print(f"⚙️ [Python FastAPI] Consuming message: {message.body}")
                                        await self._process_message(message.body)
                    except asyncio.CancelledError:
                        break
                    except Exception as e:
                        print(f"❌ [Python FastAPI] Consumer loop error: {e}")
                        await asyncio.sleep(2)
            consumer._consume_loop = types.MethodType(patched_consume_loop, consumer)
            
        await consumer.start()
        
        # Start Mock Go Engine listener in background
        go_listener_task = asyncio.create_task(mock_go_engine_xdp_consumer(rabbitmq_url))
        
        await asyncio.sleep(3)
        
        # Trigger Anomaly from Rust
        await simulate_rust_anomaly(rabbitmq_url, target_ip)
        
        # Wait for Go Engine to receive it
        result = await go_listener_task
        
        # Stop background consumer
        await consumer.stop()
        
        if result and result.get("ip") == target_ip:
            print("\n" + "="*60)
            print("🏆 SUCCESS: Closed-Loop Automation verified E2E!")
            print("   Execution Flow: MOCK RUST (Detect) -> FASTAPI (Analyze) -> MOCK GO (Block)")
            print("="*60 + "\n")
            sys.exit(0)
        else:
            print("\n💥 FAILED: Go Engine did not receive the correct block command.\n")
            sys.exit(1)
            
    except Exception as e:
        print(f"\n💥 CRITICAL TEST FAILURE: {e}\n")
        sys.exit(1)

if __name__ == "__main__":
    asyncio.run(run_e2e_test())
