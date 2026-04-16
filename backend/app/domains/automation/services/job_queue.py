"""
Job Queue with Rate Limiting for Network Automation.

Features:
- Concurrent job limit
- Per-host rate limiting
- Priority queuing
- Job status tracking
- Memory-efficient job cleanup

Standards:
- CNIAP Zero Trust Architecture
- Async-first design
"""


import asyncio
import contextlib
from collections import deque
from dataclasses import dataclass, field
from datetime import UTC, datetime
from enum import Enum, StrEnum
from typing import TYPE_CHECKING, Any
from uuid import UUID, uuid4

from structlog import get_logger

if TYPE_CHECKING:
    from collections.abc import Callable, Coroutine

logger = get_logger("automation.queue")


# ==============================================================================
# CONFIGURATION
# ==============================================================================


@dataclass
class QueueConfig:
    """Job queue configuration."""

    max_concurrent: int = 5
    """Maximum concurrent jobs."""

    max_per_host: int = 2
    """Maximum concurrent jobs per host."""

    max_queue_size: int = 100
    """Maximum pending jobs in queue."""

    job_timeout: int = 300
    """Seconds before job is considered timed out."""

    retention_hours: int = 24
    """Hours to keep completed job records."""


# ==============================================================================
# JOB STATUS
# ==============================================================================


class JobStatus(StrEnum):
    """Status of automation job."""

    PENDING = "pending"
    RUNNING = "running"
    SUCCESS = "success"
    FAILED = "failed"
    TIMEOUT = "timeout"
    CANCELLED = "cancelled"


class JobPriority(int, Enum):
    """Job priority levels."""

    LOW = 0
    NORMAL = 1
    HIGH = 2
    CRITICAL = 3


# ==============================================================================
# JOB DEFINITION
# ==============================================================================


@dataclass
class AutomationJob:
    """Automation job definition."""

    id: UUID = field(default_factory=uuid4)
    name: str = ""
    target_hosts: list[str] = field(default_factory=list)
    priority: JobPriority = JobPriority.NORMAL

    # Status tracking
    status: JobStatus = JobStatus.PENDING
    created_at: datetime = field(default_factory=lambda: datetime.now(UTC))
    started_at: datetime | None = None
    completed_at: datetime | None = None

    # Results
    result: dict[str, Any] = field(default_factory=dict)
    error: str | None = None

    # Internal
    _task: asyncio.Task[Any] | None = field(default=None, repr=False)

    @property
    def duration_seconds(self) -> float | None:
        """Get job duration in seconds."""
        if not self.started_at:
            return None
        end = self.completed_at or datetime.now(UTC)
        return (end - self.started_at).total_seconds()

    @property
    def is_terminal(self) -> bool:
        """Check if job is in terminal state."""
        return self.status in (
            JobStatus.SUCCESS,
            JobStatus.FAILED,
            JobStatus.TIMEOUT,
            JobStatus.CANCELLED,
        )

    def to_dict(self) -> dict[str, Any]:
        """Convert to dict for API response."""
        return {
            "id": str(self.id),
            "name": self.name,
            "target_hosts": self.target_hosts,
            "priority": self.priority.name,
            "status": self.status.value,
            "created_at": self.created_at.isoformat(),
            "started_at": self.started_at.isoformat() if self.started_at else None,
            "completed_at": (
                self.completed_at.isoformat() if self.completed_at else None
            ),
            "duration_seconds": self.duration_seconds,
            "error": self.error,
        }


# ==============================================================================
# JOB QUEUE
# ==============================================================================


class JobQueue:
    """
    Async job queue with rate limiting.

    Usage:
        queue = JobQueue()
        await queue.start()

        job = await queue.submit(
            name="backup_all",
            target_hosts=["sw1", "sw2"],
            work_func=backup_function,
        )

        await queue.wait_for_job(job.id)
    """

    def __init__(self, config: QueueConfig | None = None) -> None:
        self.config = config or QueueConfig()

        # Queues by priority (higher = first)
        self._pending: dict[JobPriority, deque[AutomationJob]] = {
            p: deque() for p in JobPriority
        }

        # Active jobs
        self._running: dict[UUID, AutomationJob] = {}
        self._per_host: dict[str, int] = {}

        # Completed jobs (for status lookup)
        self._completed: dict[UUID, AutomationJob] = {}

        # Control
        self._lock = asyncio.Lock()
        self._semaphore = asyncio.Semaphore(self.config.max_concurrent)
        self._processor_task: asyncio.Task[None] | None = None
        self._running_flag = False

        # Stats
        self._stats = {
            "submitted": 0,
            "completed": 0,
            "failed": 0,
            "rejected": 0,
        }

        logger.info(
            "queue.initialized",
            max_concurrent=self.config.max_concurrent,
            max_per_host=self.config.max_per_host,
        )

    @property
    def stats(self) -> dict[str, Any]:
        """Get queue statistics."""
        pending = sum(len(q) for q in self._pending.values())
        return {
            **self._stats,
            "pending": pending,
            "running": len(self._running),
            "completed_cached": len(self._completed),
        }

    async def start(self) -> None:
        """Start the queue processor."""
        if self._processor_task is not None:
            return

        self._running_flag = True
        self._processor_task = asyncio.create_task(self._process_loop())
        logger.info("queue.started")

    async def stop(self) -> None:
        """Stop the queue processor."""
        self._running_flag = False

        if self._processor_task:
            self._processor_task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._processor_task
            self._processor_task = None

        # Cancel running jobs
        for job in self._running.values():
            if job._task and not job._task.done():
                job._task.cancel()
                job.status = JobStatus.CANCELLED

        logger.info("queue.stopped")

    async def submit(
        self,
        name: str,
        target_hosts: list[str],
        work_func: Callable[..., Coroutine[Any, Any, dict[str, Any]]],
        priority: JobPriority = JobPriority.NORMAL,
        **kwargs: Any,
    ) -> AutomationJob:
        """
        Submit a job to the queue.

        Args:
            name: Job name/description
            target_hosts: List of target host identifiers
            work_func: Async function to execute
            priority: Job priority
            **kwargs: Additional arguments for work_func

        Returns:
            AutomationJob with pending status
        """
        async with self._lock:
            # Check queue size
            total_pending = sum(len(q) for q in self._pending.values())
            if total_pending >= self.config.max_queue_size:
                self._stats["rejected"] += 1
                msg = f"Queue full ({total_pending}/{self.config.max_queue_size})"
                raise ValueError(
                    msg,
                )

            job = AutomationJob(
                name=name,
                target_hosts=target_hosts,
                priority=priority,
            )

            # Store work function reference
            job._work_func = work_func  # type: ignore
            job._work_kwargs = kwargs  # type: ignore

            self._pending[priority].append(job)
            self._stats["submitted"] += 1

            logger.info(
                "queue.submitted",
                job_id=str(job.id),
                name=name,
                hosts=len(target_hosts),
                priority=priority.name,
            )

            return job

    def get_job(self, job_id: UUID) -> AutomationJob | None:
        """Get job by ID."""
        # Check running
        if job_id in self._running:
            return self._running[job_id]

        # Check completed
        if job_id in self._completed:
            return self._completed[job_id]

        # Check pending
        for queue in self._pending.values():
            for job in queue:
                if job.id == job_id:
                    return job

        return None

    async def wait_for_job(
        self,
        job_id: UUID,
        timeout: float | None = None,
    ) -> AutomationJob | None:
        """Wait for job completion."""
        timeout = timeout or self.config.job_timeout
        start = asyncio.get_event_loop().time()

        while True:
            job = self.get_job(job_id)
            if job is None:
                return None

            if job.is_terminal:
                return job

            elapsed = asyncio.get_event_loop().time() - start
            if elapsed > timeout:
                return job

            await asyncio.sleep(0.5)

    async def cancel_job(self, job_id: UUID) -> bool:
        """Cancel a pending or running job."""
        async with self._lock:
            # Check pending
            for queue in self._pending.values():
                for job in list(queue):
                    if job.id == job_id:
                        queue.remove(job)
                        job.status = JobStatus.CANCELLED
                        job.completed_at = datetime.now(UTC)
                        self._completed[job_id] = job
                        return True

            # Check running
            if job_id in self._running:
                job = self._running[job_id]
                if job._task and not job._task.done():
                    job._task.cancel()
                job.status = JobStatus.CANCELLED
                job.completed_at = datetime.now(UTC)
                self._running.pop(job_id, None)
                self._completed[job_id] = job
                return True

        return False

    async def _process_loop(self) -> None:
        """Main processing loop."""
        while self._running_flag:
            try:
                await self._process_next()
                await asyncio.sleep(0.1)
            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.exception("queue.processor_error", error=str(e))
                await asyncio.sleep(1)

    async def _process_next(self) -> None:
        """Try to process the next job."""
        async with self._lock:
            # Get highest priority job
            job: AutomationJob | None = None
            for priority in reversed(JobPriority):
                if self._pending[priority]:
                    candidate = self._pending[priority][0]

                    # Check per-host limit
                    can_run = True
                    for host in candidate.target_hosts:
                        if self._per_host.get(host, 0) >= self.config.max_per_host:
                            can_run = False
                            break

                    if can_run:
                        job = self._pending[priority].popleft()
                        break

            if job is None:
                return

            # Update per-host counts
            for host in job.target_hosts:
                self._per_host[host] = self._per_host.get(host, 0) + 1

            job.status = JobStatus.RUNNING
            job.started_at = datetime.now(UTC)
            self._running[job.id] = job

        # Execute outside lock
        await self._semaphore.acquire()
        job._task = asyncio.create_task(self._execute_job(job))

    async def _execute_job(self, job: AutomationJob) -> None:
        """Execute a single job."""
        try:
            work_func = job._work_func  # type: ignore
            kwargs = job._work_kwargs  # type: ignore

            result = await asyncio.wait_for(
                work_func(**kwargs),
                timeout=self.config.job_timeout,
            )

            job.result = result
            job.status = JobStatus.SUCCESS
            self._stats["completed"] += 1

            logger.info(
                "queue.job_completed",
                job_id=str(job.id),
                duration=job.duration_seconds,
            )

        except TimeoutError:
            job.status = JobStatus.TIMEOUT
            job.error = f"Job timed out after {self.config.job_timeout}s"
            self._stats["failed"] += 1
            logger.exception("queue.job_timeout", job_id=str(job.id))

        except asyncio.CancelledError:
            job.status = JobStatus.CANCELLED
            logger.info("queue.job_cancelled", job_id=str(job.id))

        except Exception as e:
            job.status = JobStatus.FAILED
            job.error = str(e)
            self._stats["failed"] += 1
            logger.exception("queue.job_error", job_id=str(job.id), error=str(e))

        finally:
            job.completed_at = datetime.now(UTC)

            async with self._lock:
                # Update per-host counts
                for host in job.target_hosts:
                    self._per_host[host] = max(0, self._per_host.get(host, 1) - 1)

                # Move to completed
                self._running.pop(job.id, None)
                self._completed[job.id] = job

            self._semaphore.release()


# ==============================================================================
# SINGLETON (Class-based to avoid PLW0603)
# ==============================================================================


class _JobQueueHolder:
    """Singleton holder for job queue."""

    _instance: JobQueue | None = None

    @classmethod
    async def get_instance(cls) -> JobQueue:
        """Get or create job queue singleton."""
        if cls._instance is None:
            cls._instance = JobQueue()
            await cls._instance.start()
        return cls._instance


async def get_job_queue() -> JobQueue:
    """Get or create global job queue."""
    return await _JobQueueHolder.get_instance()
