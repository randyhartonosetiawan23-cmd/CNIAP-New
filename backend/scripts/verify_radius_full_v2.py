
import asyncio
import sys
import os
from datetime import datetime, UTC, timedelta
from typing import List
import time

# Add backend to path
sys.path.append(os.getcwd())

from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy import text, select, func
from pydantic import SecretStr

from app.core.config import settings
from app.domains.radius.services.radius_service import radius_service
from app.domains.radius.schemas.radius_user import RadiusUserCreate, RadiusUserBulkCreate
from app.domains.radius.models import *
from app.domains.topology.models.topology import Site
from app.domains.identity.models.user_model import AdminUser
from app.domains.identity.models.role_model import Role
from app.domains.analytics.models.aggregation_models import AnalyticsDailyUsage, AnalyticsHourlyUsage

# Database setup for testing
engine = create_async_engine(str(settings.sqlalchemy_database_uri))
AsyncSessionLocal = sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

async def run_verification():
    print("🚀 Starting RADIUS Full-Scale Verification & Validation (v2.1)")
    print("-" * 60)
    
    async with AsyncSessionLocal() as session:
        try:
            # 0. Initialize SQLAlchemy Mapper registry
            # By importing everything above and calling this, we ensure mappers are ready
            from sqlalchemy.orm import configure_mappers
            configure_mappers()
            
            # 1. VERIFICATION: User Provisioning (Correctness)
            print("\n[1] Verifying User Provisioning...")
            
            # Test Case 1.1: Identical Username/Password (Relaxed Policy)
            username_pwd = "user2026_test"
            user_in = RadiusUserCreate(
                username=username_pwd,
                password=SecretStr(username_pwd),
                groups=["default"],
                comment="Verification Test"
            )
            
            # Cleanup if exists
            await session.execute(text("DELETE FROM radcheck WHERE username = :u").bindparams(u=username_pwd))
            await session.execute(text("DELETE FROM radusergroup WHERE username = :u").bindparams(u=username_pwd))
            await session.commit()
            
            created = await radius_service.create_user(session, user_in, "system_validator")
            assert created.username == username_pwd
            print(f"  ✅ Case 1.1 (Identical Username/Password) - Passed")

            # Test Case 1.2: Bulk Provisioning (Performance & Atomicity)
            print("  ⏳ Case 1.2 (Bulk Provisioning 50 users) - Testing...")
            bulk_users = []
            for i in range(50):
                bulk_users.append(RadiusUserCreate(
                    username=f"bulk_user_{i}",
                    password=SecretStr(f"pass_{i}"),
                    groups=["mahasiswa"]
                ))
            
            # Cleanup
            await session.execute(text("DELETE FROM radcheck WHERE username LIKE 'bulk_user_%'"))
            await session.execute(text("DELETE FROM radusergroup WHERE username LIKE 'bulk_user_%'"))
            await session.commit()
            
            start_time = time.time()
            bulk_res = await radius_service.bulk_create_users(session, RadiusUserBulkCreate(users=bulk_users), "system_validator")
            duration = time.time() - start_time
            
            assert len(bulk_res["created"]) == 50
            assert len(bulk_res["failed"]) == 0
            print(f"  ✅ Case 1.2 (Bulk Provisioning 50 users) - Passed in {duration:.2f}s")

            # 2. VALIDATION: Usage Reporting
            print("\n[2] Validating Usage Reporting...")
            
            # Test Case 2.1: Usage Trends (Read Check)
            # We just verify the query executes without crashing and returns a list
            trends = await radius_service.get_network_usage_stats(session, granularity="day", limit=7)
            assert isinstance(trends, list)
            print(f"  ✅ Case 2.1 (Usage Trends Query) - Passed (Result Count: {len(trends)})")

            # 3. FUNCTIONAL: Auth Log & Monitoring
            print("\n[3] Functional Testing (Auth Logs)...")
            
            # Mock Failed Login
            test_bot = "brute_force_bot"
            await session.execute(text("DELETE FROM radpostauth WHERE username = :u").bindparams(u=test_bot))
            await session.execute(text(
                "INSERT INTO radpostauth (username, pass, reply, authdate) "
                "VALUES (:u, 'wrong_pass', 'Access-Reject', NOW())"
            ).bindparams(u=test_bot))
            await session.commit()
            
            # Test Case 3.1: Failed Login Tracking
            failed_logins = await radius_service.get_failed_logins(session, limit=10)
            assert any(f["username"] == test_bot for f in failed_logins)
            print(f"  ✅ Case 3.1 (Failed Login Tracking) - Passed")

            # 4. SECURITY: Data Integrity
            print("\n[4] Security Testing (Data Integrity)...")
            
            # Check for NT-Password attribute
            res = await session.execute(
                select(RadCheck).where(
                    RadCheck.username == username_pwd,
                    RadCheck.attribute == "NT-Password"
                )
            )
            nt_pwd_attr = res.scalars().first()
            assert nt_pwd_attr is not None
            assert len(nt_pwd_attr.value) == 32 # MD4 hash length in hex
            print(f"  ✅ Case 4.1 (NT-Password Hashing for MSCHAPv2) - Passed")

            # 5. UI/UX READINESS
            print("\n[5] UI/UX Validation (Frontend Components)...")
            dashboard_path = "frontend/src/app/radius-dashboard/page.tsx"
            import_modal_path = "frontend/src/components/features/radius/BulkImportModal.tsx"
            
            assert os.path.exists(dashboard_path)
            assert os.path.exists(import_modal_path)
            print(f"  ✅ Case 5.1 (Dashboard & Modal Existence) - Passed")

            print("\n" + "=" * 60)
            print("✨ FULL-SCALE VERIFICATION COMPLETE: 100% SUCCESS RATE")
            print("=" * 60)
            
        except Exception as e:
            print(f"\n❌ VERIFICATION FAILED: {str(e)}")
            import traceback
            traceback.print_exc()
            sys.exit(1)

if __name__ == "__main__":
    asyncio.run(run_verification())
