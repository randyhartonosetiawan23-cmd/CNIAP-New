import asyncio
import json
import uuid
from datetime import datetime, UTC
from app.core.rabbitmq import rabbitmq_publisher

async def simulate_anomaly():
    """
    Simulates a Rust Engine anomaly detection event.
    """
    print("🚀 Starting Anomaly Simulation...")
    
    # Mock payload matching Rust Engine format expected by AnomalyConsumer
    anomaly_payload = {
        "event_id": str(uuid.uuid4()),
        "anomaly_type": "Brute Force Attempt [SIMULATED]",
        "src_ip": "10.200.0.123",
        "description": "Detected 50+ failed login attempts within 10 seconds from a single source.",
        "severity": 3,  # Critical/High
        "bytes": 500000,
        "timestamp": datetime.now(UTC).isoformat()
    }
    
    print(f"📡 Publishing mock anomaly: {anomaly_payload['anomaly_type']} from {anomaly_payload['src_ip']}")
    
    try:
        await rabbitmq_publisher.publish(
            message=anomaly_payload,
            routing_key="rust.anomaly.detected"
        )
        print("✅ Mock anomaly published successfully to 'campus.events' exchange.")
        
        # Give some time for the consumer to process
        print("⏳ Waiting 3 seconds for backend processing...")
        await asyncio.sleep(3)
        
    except Exception as e:
        print(f"❌ Failed to publish anomaly: {str(e)}")

if __name__ == "__main__":
    asyncio.run(simulate_anomaly())
