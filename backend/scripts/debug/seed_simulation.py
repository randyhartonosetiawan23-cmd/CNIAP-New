import asyncio

# ruff: noqa: S311, S106, G004, F401
import random
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any, cast

from app.db.session import AsyncSessionLocal
from app.domains.ai.models.ai_core_models import AnomalyEvent
from app.domains.ai.schemas import AnomalySeverity
from app.domains.observability.models.monitoring_model import (
    MetricsAggregate,
    PeriodType,
)
from app.domains.radius.models.radius_models import Nas, NasType, RadAcct, SnmpVersion
from sqlalchemy import select

# [FIX] Import Topology models to resolve SQLAlchemy relationships (Site, Rack, Room)
try:
    # [FIX] Import IPAM Subnet model (referenced by Topology/Site?)
    from app.domains.ipam.models.ipam_models import Subnet
    from app.domains.topology.models.topology import Rack, Room, Site
except ImportError:
    pass


# Setup basic logging
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


async def seed_simulation() -> None:
    async with AsyncSessionLocal() as db:
        try:
            logger.info("🌱 Starting Database Simulation Seeding (Async)...")

            # --------------------------------------------------------------------------
            # 2. SEED DEVICES (NAS)
            # --------------------------------------------------------------------------
            logger.info("📡 Seeding Network Devices (NAS)...")
            nas_list = []
            locations = [
                "Library",
                "Dormitory A",
                "Dormitory B",
                "Main Hall",
                "Lab 1",
                "Cafeteria",
            ]
            vendors = [
                NasType.MIKROTIK,
                NasType.CISCO,
                NasType.RUIJIE,
                NasType.UBIQUITI,
            ]

            for i in range(10):
                nas_ip = f"192.168.10.{100 + i}"
                nas_check = await db.execute(
                    select(Nas).where(cast(Any, Nas.nasname) == nas_ip)
                )
                existing = nas_check.scalars().first()

                if not existing:
                    nas = Nas(
                        nasname=nas_ip,
                        shortname=f"sim-ap-{i + 1}",
                        type_=random.choice(vendors),
                        secret="testing123",
                        ports=24,
                        server="default",
                        community="public",
                        snmp_version=SnmpVersion.V2C,
                        description=f"[SIM] AP {locations[i % len(locations)]}",
                        is_monitored=True,
                    )
                    db.add(nas)
                    nas_list.append(nas)
                else:
                    nas_list.append(existing)

            await db.commit()
            for nas in nas_list:
                await db.refresh(nas)

            logger.info(f"✅ Users & Devices ready: {len(nas_list)} NAS devices.")

            # --------------------------------------------------------------------------
            # 3. SEED RADIUS SESSIONS (Active & History)
            # --------------------------------------------------------------------------
            logger.info("👤 Seeding RADIUS Sessions...")
            users = [f"student{i}" for i in range(100, 150)] + ["admin", "teacher1"]

            # Active Sessions
            for _ in range(25):  # 25 Active users
                user = random.choice(users)
                nas = random.choice(nas_list)
                start_time = datetime.now(UTC) - timedelta(
                    minutes=random.randint(5, 300)
                )

                session = RadAcct(
                    acctsessionid=f"sim-sess-{uuid.uuid4().hex[:8]}",
                    acctuniqueid=uuid.uuid4().hex,
                    username=user,
                    groupname="student-group",
                    realm="cniap.local",
                    nasipaddress=nas.nasname,
                    nasportid="ether1",
                    nasporttype="ethernet",
                    acctstarttime=start_time,
                    acctupdatetime=datetime.now(UTC),
                    acctstoptime=None,  # Active
                    acctsessiontime=random.randint(300, 18000),
                    acctinputoctets=random.randint(1000000, 500000000),
                    acctoutputoctets=random.randint(5000000, 1000000000),
                    calledstationid=f"MAC-{nas.nasname}",
                    callingstationid=f"AA:BB:CC:DD:EE:{random.randint(10, 99)}",
                    framedipaddress=f"10.50.0.{random.randint(10, 250)}",
                )
                db.add(session)

            # Closed Sessions (History)
            for _ in range(50):
                user = random.choice(users)
                nas = random.choice(nas_list)
                end_time = datetime.now(UTC) - timedelta(hours=random.randint(1, 48))

                session = RadAcct(
                    acctsessionid=f"sim-hist-{uuid.uuid4().hex[:8]}",
                    acctuniqueid=uuid.uuid4().hex,
                    username=user,
                    groupname="student-group",
                    nasipaddress=nas.nasname,
                    acctstarttime=start_time,
                    acctstoptime=end_time,
                    acctsessiontime=int((end_time - start_time).total_seconds()),
                    acctinputoctets=random.randint(500000, 100000000),
                    acctoutputoctets=random.randint(1000000, 500000000),
                    calledstationid=f"MAC-{nas.nasname}",
                    callingstationid=f"AA:BB:CC:DD:EE:{random.randint(10, 99)}",
                )
                db.add(session)

            await db.commit()
            logger.info("✅ Sessions populated.")

            # --------------------------------------------------------------------------
            # 4. SEED METRICS AGGREGATES (For Charts)
            # --------------------------------------------------------------------------
            logger.info("📊 Seeding Metrics Aggregates...")
            now = datetime.now(UTC)

            for nas in nas_list:
                # Generate 7 days of hourly data (approx 168 records per device)
                for i in range(24 * 7):
                    t_start = now - timedelta(hours=i + 1)
                    t_end = now - timedelta(hours=i)

                    # Sine wave simulation for traffic
                    base_traffic = 10000000  # 10MB
                    traffic_in = int(base_traffic * (random.random() * 2))
                    traffic_out = int(base_traffic * (random.random() * 3))

                    metric = MetricsAggregate(
                        device_id=nas.id,
                        period_type=PeriodType.HOUR,
                        period_start=t_start,
                        period_end=t_end,
                        total_bytes_in=traffic_in,
                        total_bytes_out=traffic_out,
                        total_packets_in=traffic_in // 1500,
                        total_packets_out=traffic_out // 1500,
                        sample_count=12,  # 1 per 5 min
                        speed_in_avg=float(traffic_in / 3600 * 8),  # bps
                        speed_out_avg=float(traffic_out / 3600 * 8),
                    )
                    db.add(metric)

            await db.commit()
            logger.info("✅ Metrics populated.")

            # --------------------------------------------------------------------------
            # 5. SEED AI ANOMALIES
            # --------------------------------------------------------------------------
            logger.info("🤖 Seeding AI Anomalies...")
            anomaly_types = [
                "traffic_spike",
                "brute_force_attack",
                "port_scan",
                "unusual_login_location",
            ]

            for _ in range(5):
                anomaly = AnomalyEvent(
                    id=uuid.uuid4(),
                    timestamp=datetime.now(UTC)
                    - timedelta(hours=random.randint(0, 24)),
                    type=random.choice(anomaly_types),
                    severity=random.choice(
                        [
                            AnomalySeverity.HIGH,
                            AnomalySeverity.CRITICAL,
                            AnomalySeverity.MEDIUM,
                        ]
                    ),
                    description=f"Detected unusual activity pattern from {random.choice(users)}",
                    affected_entity=random.choice(users),
                    confidence_score=random.uniform(0.75, 0.99),
                    source="ai_simulation",
                    is_resolved=False,
                )
                db.add(anomaly)

            await db.commit()
            logger.info("✅ Anomalies populated.")

            logger.info("🚀 SIMULATION SEEDING COMPLETE!")

        except Exception:
            logger.exception("❌ Seeding failed")
            await db.rollback()
            raise


if __name__ == "__main__":
    asyncio.run(seed_simulation())
