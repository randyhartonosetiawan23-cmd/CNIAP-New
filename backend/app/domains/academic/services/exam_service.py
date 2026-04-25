import logging
from typing import TYPE_CHECKING

from sqlalchemy import select

from app.core.cache import cache
from app.domains.academic.models.academic import AcademicYear, ExamSchedule, Semester
from app.domains.policy.services.policy_service import PolicyService
from app.domains.radius.models import Nas
from app.domains.radius.services.radius_coa_service import RadiusCoAService

if TYPE_CHECKING:
    from datetime import datetime
    from uuid import UUID

    from sqlalchemy.ext.asyncio import AsyncSession

logger = logging.getLogger(__name__)


class ExamService:
    def __init__(self, db: AsyncSession) -> None:  # Changed type hint to AsyncSession
        self.db = db
        # We might need these services.
        # Ideally, we should inject them or import them.
        # For now, we assume standard usage.
        self.policy_service = PolicyService(db)
        self.coa_service = (
            RadiusCoAService()
        )  # Assuming it handles its own Redis/MQ connection

    async def get_active_schedule(
        self,
        location_id: UUID,
    ) -> ExamSchedule | None:  # Added async
        """
        Check if there is an active exam at this location.
        Used by Policy Engine during authentication.
        """
        # Search for active (is_active=True) schedule that includes this location
        # Since location_ids is an ARRAY(UUID), we use proper containment check
        stmt = select(ExamSchedule).where(
            ExamSchedule.is_active,
            ExamSchedule.location_ids.any(location_id),
        )
        result = await self.db.execute(stmt)  # Added await
        return result.scalars().first()

    async def toggle_exam_mode(
        self,
        schedule_id: UUID,
        enable: bool,
    ) -> bool:  # Added async
        """
        Activate or Deactivate an exam schedule.
        Triggers Mass COA to kick users in affected locations.
        """
        schedule = await self.db.get(ExamSchedule, schedule_id)  # Added await
        if not schedule:
            msg = f"Exam Schedule {schedule_id} not found"
            raise ValueError(msg)

        schedule.is_active = enable
        await self.db.commit()  # Added await
        await self.db.refresh(schedule)  # Added await

        # Update Redis State for fast lookup
        # Key: site:{site_id}:compus_mode = "exam" if enabled else None
        # But wait, logic should be:
        # If enabled -> Set key
        # If disabled -> Del key

        # Ensure Redis is available
        if cache.redis:  # Changed logic for Redis availability check
            for loc_id in schedule.location_ids:
                redis_key = f"site:{loc_id}:academic_mode"
                if enable:
                    # Store the policy ID to enforce
                    await cache.redis.set(redis_key, str(schedule.policy_id))
                else:
                    await cache.redis.delete(redis_key)

                # Trigger Mass Disconnect for this location (Simulation)
                logger.info(
                    "Triggering Mass CoA (Simulation) for location %s (Exam Mode: %s)",
                    loc_id,
                    enable,
                )

            # Update Redis State for fast lookup
            # Key: nas:{ip}:exam_policy = policy_id

            # Resolve all NAS IPs in these locations
            nas_stmt = select(Nas.ip_address).where(
                Nas.site_id.in_(schedule.location_ids),
            )
            nas_result = await self.db.execute(nas_stmt)  # Added await
            nas_ips = nas_result.scalars().all()

            for ip in nas_ips:
                redis_key = f"nas:{ip}:exam_policy"
                if enable:
                    await cache.redis.set(redis_key, str(schedule.policy_id))
                    logger.info(
                        "Exam Mode ENABLED for NAS %s -> Policy %s",
                        ip,
                        schedule.policy_id,
                    )
                else:
                    await cache.redis.delete(redis_key)
                    logger.info("Exam Mode DISABLED for NAS %s", ip)

                logger.info("Triggering Mass CoA for NAS %s", ip)
        else:
            logger.warning(
                "Redis not available, skipping Redis state update for Exam Mode",
            )

        return True

    async def create_year(
        self,
        name: str,
        start: datetime,
        end: datetime,
    ) -> AcademicYear:  # Added async
        year = AcademicYear(name=name, start_date=start, end_date=end)
        self.db.add(year)
        await self.db.commit()  # Added await
        return year

    async def list_semesters(
        self,
        *,
        year_id: UUID | None = None,
        skip: int = 0,
        limit: int = 100,
    ) -> list[Semester]:
        """List semesters with optional academic year filter and pagination."""
        stmt = select(Semester)
        if year_id is not None:
            stmt = stmt.where(Semester.academic_year_id == year_id)
        stmt = stmt.offset(skip).limit(limit)
        result = await self.db.execute(stmt)
        return list(result.scalars().all())

    async def list_schedules(
        self,
        *,
        skip: int = 0,
        limit: int = 100,
    ) -> list[ExamSchedule]:
        """List exam schedules with pagination."""
        stmt = select(ExamSchedule).offset(skip).limit(limit)
        result = await self.db.execute(stmt)
        return list(result.scalars().all())

    async def create_semester(
        self,
        name: str,
        year_id: UUID,
    ) -> Semester:  # Added async
        sem = Semester(name=name, academic_year_id=year_id)
        self.db.add(sem)
        await self.db.commit()  # Added await
        return sem

    async def create_exam_schedule(  # Added async
        self,
        name: str,
        semester_id: UUID,
        start: datetime,
        end: datetime,
        locations: list[UUID],
        policy_id: UUID,
    ) -> ExamSchedule:
        exam = ExamSchedule(
            name=name,
            semester_id=semester_id,
            start_time=start,
            end_time=end,
            location_ids=locations,
            policy_id=policy_id,
        )
        self.db.add(exam)
        await self.db.commit()  # Added await
        return exam
