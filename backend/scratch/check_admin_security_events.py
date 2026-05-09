import asyncio
from sqlmodel import select, desc
from app.db.session import AsyncSessionLocal

# Import all models to ensure mapper is initialized correctly
from app.domains.identity.models.user_model import AdminUser
from app.domains.identity.models.role_model import Role
from app.domains.topology.models.topology import Site, Room, Rack
from app.domains.radius.models.radius_models import RadCheck, Nas
from app.domains.radius.models.radius_qos import RadiusBandwidthProfile
from app.domains.observability.models.audit_model import AuditLog, AdminLoginEvent, AuthAttempt

async def check_admin_security_events():
    async with AsyncSessionLocal() as session:
        print("--- ADMIN LOGIN EVENTS ---")
        stmt_login = select(AdminLoginEvent).order_by(desc(AdminLoginEvent.occurred_at)).limit(10)
        result_login = await session.execute(stmt_login)
        logins = result_login.scalars().all()
        for l in logins:
            print(f"{l.occurred_at.strftime('%Y-%m-%d %H:%M'):<20} {l.username_attempted:<15} {l.client_ip:<15} Success: {str(l.success):<6} Reason: {l.failure_reason or 'None'}")
        
        print("\n--- AUTH ATTEMPTS ---")
        stmt_auth = select(AuthAttempt).order_by(desc(AuthAttempt.attempted_at)).limit(10)
        result_auth = await session.execute(stmt_auth)
        auths = result_auth.scalars().all()
        for a in auths:
            print(f"{a.attempted_at.strftime('%Y-%m-%d %H:%M'):<20} {a.username or 'None':<15} {a.ip_address:<15} Success: {str(a.success):<6} Reason: {a.failure_reason or 'None'}")

        print("\n--- AUDIT LOGS (Security related) ---")
        stmt_audit = select(AuditLog).where(
            (AuditLog.action.contains("auth")) | 
            (AuditLog.action.contains("login")) |
            (AuditLog.action == "account_locked")
        ).order_by(desc(AuditLog.timestamp)).limit(10)
        result_audit = await session.execute(stmt_audit)
        audits = result_audit.scalars().all()
        for au in audits:
            print(f"{au.timestamp.strftime('%Y-%m-%d %H:%M'):<20} {au.action:<20} {au.username or 'None':<15} Success: {str(au.success):<6}")

if __name__ == "__main__":
    asyncio.run(check_admin_security_events())
