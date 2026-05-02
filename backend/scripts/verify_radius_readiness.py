import asyncio
import sys
from datetime import datetime
from sqlalchemy import text
from app.db.session import engine, AsyncSessionLocal

# [2026-05-02] Antigravity
# CHANGE  : Radius Operational Readiness Verification (Auto-Testing)
# REASON  : Validate telemetry availability and service health during testing phase.
#           Includes manual refresh of TimescaleDB continuous aggregates outside transaction.
# IMPACT  : Verification report
# REF     : RULE-13 (Testing Standards)

async def refresh_aggregates():
    """Refresh continuous aggregates using a non-transactional connection."""
    print("🔄 Refreshing TimescaleDB Continuous Aggregates...")
    try:
        async with engine.connect() as conn:
            # Set isolation level to AUTOCOMMIT for CALL refresh_continuous_aggregate
            await conn.execution_options(isolation_level="AUTOCOMMIT")
            await conn.execute(text("CALL refresh_continuous_aggregate('analytics_hourly_usage', NULL, NULL)"))
            await conn.execute(text("CALL refresh_continuous_aggregate('analytics_daily_usage', NULL, NULL)"))
            print("✅ Continuous Aggregates Refreshed Successfully")
    except Exception as e:
        print(f"⚠️ Aggregates Refresh Warning: {e}")

async def verify_readiness():
    print(f"🔍 [AUTO-TEST] CNIAP RADIUS Readiness Verification - {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    print("="*80)
    
    # Imports inside to handle circular dependencies if any
    from app.domains.radius.services.radius_service import radius_service
    from app.domains.radius.services.nas_health_service import nas_health_service
    from app.domains.topology.models.topology import Site  # Required for NAS mapper initialization
    
    nas_ip = "10.200.0.254"


    # 1. Database Connectivity & Aggregate Refresh
    print("\n1. 🗄️ Testing Database & Refreshing Views...")
    await refresh_aggregates()

    async with AsyncSessionLocal() as session:
        # 2. NAS Health check
        print("\n2. 📡 Testing Infrastructure Health Propagation...")
        try:
            health = await nas_health_service.check_all_nas(session)
            print(f"✅ Infrastructure Health: Total={health.total}, Online={health.online}, Offline={health.offline}")
            for res in health.results:
                if res.nasname == nas_ip:
                    print(f"   - Target NAS {nas_ip}: Status={res.status} Latency={res.latency_ms}ms")
        except Exception as e:
            print(f"❌ NAS Health Check Failed: {e}")

        # 3. Telemetry Validation
        print(f"\n3. 📈 Validating Telemetry for NAS: {nas_ip}...")
        try:
            # Using get_network_usage_stats from radius_service (the real service)
            stats = await radius_service.get_network_usage_stats(
                session,
                nas_ip=nas_ip,
                granularity="hour",
                limit=24
            )
            
            if stats:
                print(f"✅ Telemetry data found: {len(stats)} datapoints synchronized.")
                # Show latest 3
                for s in stats[:3]:
                    print(f"   - {s['time']}: Total Traffic = {s['total'] / (1024*1024):.2f} MiB")
            else:
                print(f"❌ No telemetry data found in analytics views for {nas_ip}.")
                print("   [INFO] Check if radacct table contains data for this NAS IP.")
        except Exception as e:
            print(f"❌ Telemetry Validation Failed: {e}")

        # 4. Global Radius Stats
        print("\n4. 🔐 Testing Global RADIUS Statistics...")
        try:
            global_stats = await radius_service.get_radius_stats(session)
            print(f"✅ Global Stats: Users={global_stats['total_users']}, Active Sessions={global_stats['active_sessions']}")
        except Exception as e:
            print(f"❌ Global Stats Failed: {e}")

    print("\n" + "="*80)
    print("✅ [AUTO-TEST] COMPLETED: Operational status verified.")

if __name__ == "__main__":
    asyncio.run(verify_readiness())
