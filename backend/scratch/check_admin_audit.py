import asyncio
from sqlmodel import select, desc
from app.db.session import AsyncSessionLocal
from app.domains.identity.models.user_model import AdminUser
from app.domains.identity.models.role_model import Role
from app.domains.topology.models.topology import Site, Room, Rack
from app.domains.radius.models.radius_models import RadCheck, Nas
from app.domains.radius.models.radius_qos import RadiusBandwidthProfile
from app.domains.observability.models.audit_model import AuditLog

async def check_admin_audit():
    async with AsyncSessionLocal() as session:
        print("Checking recent admin login security events...\n")
        # Look for actions like 'account_locked', 'auth.failed_attempt' or anything containing 'login' or 'auth'
        stmt = select(AuditLog).where(
            (AuditLog.action.contains("auth")) | 
            (AuditLog.action.contains("login")) |
            (AuditLog.action == "account_locked")
        ).order_by(desc(AuditLog.created_at)).limit(20)
        
        result = await session.execute(stmt)
        logs = result.scalars().all()
        
        if not logs:
            print("No recent admin login security events found in audit logs.")
            return

        print(f"{'Time':<20} {'Action':<20} {'Username':<15} {'IP':<15} {'Success':<8}")
        print("-" * 80)
        for log in logs:
            print(f"{log.created_at.strftime('%Y-%m-%d %H:%M'):<20} {log.action:<20} {log.username or 'None':<15} {log.ip_address or 'None':<15} {str(log.success):<8}")

if __name__ == "__main__":
    asyncio.run(check_admin_audit())
