import asyncio
from sqlmodel import select, desc
from app.db.session import AsyncSessionLocal
from app.domains.identity.models.user_model import AdminUser
from app.domains.identity.models.role_model import Role
from app.domains.topology.models.topology import Site, Room, Rack
from app.domains.radius.models.radius_models import RadCheck, Nas, RadPostAuth
from app.domains.radius.models.radius_qos import RadiusBandwidthProfile
from app.domains.observability.models.audit_model import AuditLog, AdminLoginEvent, AuthAttempt

async def check_all_recent_auth():
    async with AsyncSessionLocal() as session:
        print("Checking ALL recent authentication activity (last 50)...\n")
        
        # 1. Radius Auth
        print("--- RADIUS AUTH (radpostauth) ---")
        stmt_radius = select(RadPostAuth).order_by(desc(RadPostAuth.authdate)).limit(20)
        result_radius = await session.execute(stmt_radius)
        radius_logs = result_radius.scalars().all()
        for r in radius_logs:
            print(f"{r.authdate.strftime('%Y-%m-%d %H:%M'):<20} {r.username:<15} Result: {r.reply:<15}")

        # 2. Admin Auth Attempts
        print("\n--- ADMIN AUTH ATTEMPTS (auth_attempts) ---")
        stmt_auth = select(AuthAttempt).order_by(desc(AuthAttempt.attempted_at)).limit(20)
        result_auth = await session.execute(stmt_auth)
        auths = result_auth.scalars().all()
        for a in auths:
            print(f"{a.attempted_at.strftime('%Y-%m-%d %H:%M'):<20} {a.username or 'None':<15} Success: {str(a.success):<6} Reason: {a.failure_reason or 'None'}")

if __name__ == "__main__":
    asyncio.run(check_all_recent_auth())
