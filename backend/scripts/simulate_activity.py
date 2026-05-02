import asyncio
import random
from datetime import datetime, timedelta, timezone

from sqlalchemy import text
from sqlmodel import select

from app.db.session import async_session_factory
from app.domains.topology.models.topology import Site, Rack, Room # Register Topology models
from app.domains.radius.models.radius_models import RadAcct, Nas
from app.domains.traffic.models.dns_logs import DNSTopDomainsHourly
from app.domains.observability.models.audit_model import AuditLog

# Configuration
NUM_SESSIONS = 50
NUM_DNS = 20
NUM_AUDIT = 15

DOMAINS = [
    ("google.com", "Search"), ("youtube.com", "Video"), ("facebook.com", "Social"),
    ("netflix.com", "Video"), ("instagram.com", "Social"), ("whatsapp.com", "Messaging"),
    ("zoom.us", "Conferencing"), ("microsoft.com", "Tech"), ("aws.amazon.com", "Cloud"),
    ("wikipedia.org", "Education"), ("github.com", "Dev"), ("stackoverflow.com", "Dev"),
    ("politala.ac.id", "Education"), ("siakad.politala.ac.id", "Internal"),
    ("elearning.politala.ac.id", "Internal")
]

USERS = [f"user{i}" for i in range(1, 21)]
MACS = [f"00:1A:2B:3C:4D:{i:02X}" for i in range(50)]

async def simulate():
    print("🚀 Starting Dashboard Activity Simulation...")
    
    async with async_session_factory() as session:
        # 1. Simulate Traffic (RadAcct)
        print(f"📊 Generating {NUM_SESSIONS} active sessions...")
        now = datetime.now(timezone.utc)
        
        for i in range(NUM_SESSIONS):
            start_time = now - timedelta(minutes=random.randint(10, 300))
            is_active = random.random() > 0.3
            
            acct = RadAcct(
                acctsessionid=f"sim-{random.randint(10000,99999)}",
                acctuniqueid=f"uniq-{random.randint(100000,999999)}",
                username=random.choice(USERS),
                nasipaddress="10.200.0.254",
                acctstarttime=start_time,
                acctstoptime=None if is_active else (start_time + timedelta(minutes=random.randint(5, 60))),
                acctinputoctets=random.randint(1_000_000, 500_000_000), # 1MB - 500MB
                acctoutputoctets=random.randint(10_000_000, 2_000_000_000), # 10MB - 2GB
                calledstationid="SSID-Campus",
                callingstationid=random.choice(MACS),
                framedipaddress=f"192.168.50.{random.randint(10, 250)}"
            )
            session.add(acct)
            
        # 2. Simulate DNS Top Domains (Aggregated Hourly)
        print(f"🌐 Generating {NUM_DNS} DNS hourly stats...")
        hour_start = now.replace(minute=0, second=0, microsecond=0)
        
        for dom, cat in DOMAINS:
            hits = random.randint(100, 10000)
            stat = DNSTopDomainsHourly(
                hour=hour_start,
                domain=dom,
                category=cat,
                hit_count=hits,
                unique_clients=random.randint(10, hits // 10),
                bytes_estimate=hits * random.randint(500, 5000)
            )
            session.add(stat)
            
        # 3. Simulate Audit Logs
        print(f"🛡️ Generating {NUM_AUDIT} audit logs...")
        ACTIONS = ["LOGIN", "CONFIG_CHANGE", "USER_UPDATE", "DEVICE_REBOOT", "POLICY_UPDATE"]
        SEVERITY = ["INFO", "INFO", "WARNING", "CRITICAL", "INFO"]
        
        for i in range(NUM_AUDIT):
            act = random.choice(ACTIONS)
            sev = "INFO"
            if act == "CONFIG_CHANGE": sev = "WARNING"
            if act == "DEVICE_REBOOT": sev = "CRITICAL"
            
            log = AuditLog(
                username="admin",
                action=act,
                entity_id=str(random.randint(1, 100)),
                entity_type="system",
                ip_address="192.168.10.5",
                success=True,
                details={"simulated": True, "reason": "Dashboard Test"},
                severity=sev.lower(), # Model expects lowercase typically or matches string
                timestamp=now - timedelta(minutes=random.randint(1, 120))
            )
            session.add(log)
        
        await session.commit()
        print("✅ Simulation Data Committed to Database!")

if __name__ == "__main__":
    asyncio.run(simulate())
