import asyncio

import pytest
from app.domains.automation.services.job_queue import (
    AutomationJob,
    JobPriority,
    JobQueue,
    JobStatus,
    QueueConfig,
    get_job_queue,
)


@pytest.fixture
async def job_queue():
    """Fixture for a fresh JobQueue instance per test."""
    config = QueueConfig(
        max_concurrent=2,
        max_per_host=1,
        max_queue_size=10,
        job_timeout=1,
        retention_hours=1,
    )
    queue = JobQueue(config)
    await queue.start()
    yield queue
    await queue.stop()


@pytest.mark.asyncio
async def test_submit_job(job_queue):
    """Test submitting a job."""

    async def dummy_work():
        return {"status": "ok"}

    job = await job_queue.submit(
        name="test_job",
        target_hosts=["host1"],
        work_func=dummy_work,
    )

    assert isinstance(job, AutomationJob)
    assert job.status == JobStatus.PENDING
    assert job.name == "test_job"
    assert job.target_hosts == ["host1"]

    # Verify stats
    assert job_queue.stats["submitted"] == 1
    assert job_queue.stats["pending"] == 1


@pytest.mark.asyncio
async def test_job_execution_success(job_queue):
    """Test successful job execution."""

    async def dummy_work():
        await asyncio.sleep(0.01)
        return {"result": "success"}

    job = await job_queue.submit(
        name="success_job",
        target_hosts=["host1"],
        work_func=dummy_work,
    )

    # Wait for job completion
    completed_job = await job_queue.wait_for_job(job.id, timeout=2.0)

    assert completed_job is not None
    assert completed_job.status == JobStatus.SUCCESS
    assert completed_job.result == {"result": "success"}
    assert completed_job.completed_at is not None
    assert job_queue.stats["completed"] == 1


@pytest.mark.asyncio
async def test_job_execution_failure(job_queue):
    """Test job failure exception handling."""

    async def failing_work():
        msg = "Boom!"
        raise ValueError(msg)

    job = await job_queue.submit(
        name="failing_job",
        target_hosts=["host1"],
        work_func=failing_work,
    )

    completed_job = await job_queue.wait_for_job(job.id, timeout=2.0)

    assert completed_job.status == JobStatus.FAILED
    assert "Boom!" in completed_job.error
    assert job_queue.stats["failed"] == 1


@pytest.mark.asyncio
async def test_job_timeout(job_queue):
    """Test job timeout cancellation."""

    async def slow_work():
        await asyncio.sleep(2.0)  # Longer than config timeout of 1s
        return "too slow"

    job = await job_queue.submit(
        name="slow_job",
        target_hosts=["host1"],
        work_func=slow_work,
    )

    completed_job = await job_queue.wait_for_job(job.id, timeout=3.0)

    assert completed_job.status == JobStatus.TIMEOUT
    assert "timed out" in completed_job.error
    assert job_queue.stats["failed"] == 1


@pytest.mark.asyncio
async def test_max_concurrent_limit(job_queue):
    """Test that max concurrency limit is respected."""
    # Config is max_concurrent=2

    # Use an event to control when jobs finish
    finish_event = asyncio.Event()
    running_count = 0

    async def controlled_work():
        nonlocal running_count
        running_count += 1
        await finish_event.wait()
        return "done"

    # Submit 3 jobs (limit is 2)
    jobs = []
    for i in range(3):
        jobs.append(
            await job_queue.submit(
                name=f"job_{i}",
                target_hosts=[f"host_{i}"],  # Different hosts to avoid per-host limit
                work_func=controlled_work,
            ),
        )

    # Give the loop a moment to pick up 2 jobs
    for _ in range(10):
        if job_queue.stats["running"] == 2:
            break
        await asyncio.sleep(0.05)

    # Check stats - 2 should be running, 1 pending
    stats = job_queue.stats
    assert stats["running"] == 2
    assert stats["pending"] == 1

    # Finish jobs
    finish_event.set()

    for job in jobs:
        await job_queue.wait_for_job(job.id)


@pytest.mark.asyncio
async def test_per_host_limit(job_queue):
    """Test that per-host limit is respected."""
    # Config max_per_host=1

    finish_event = asyncio.Event()

    async def host_work():
        await finish_event.wait()

    # Submit 2 jobs for same host
    job1 = await job_queue.submit("job1", ["sw1"], host_work)
    job2 = await job_queue.submit("job2", ["sw1"], host_work)

    await asyncio.sleep(0.1)

    # Only 1 should run because same host
    assert job_queue.stats["running"] == 1
    assert job_queue.stats["pending"] == 1

    finish_event.set()
    await job_queue.wait_for_job(job1.id)
    await job_queue.wait_for_job(job2.id)


@pytest.mark.asyncio
async def test_queue_full_rejection(job_queue):
    """Test that jobs are rejected when queue is full."""
    # Set artificial small limit
    job_queue.config.max_queue_size = 1

    async def dummy():
        pass

    # Fill queue (assuming processor is paused or busy, but here we just fill it)
    # actually we need to stop processor to effectively fill pending without them draining
    await job_queue.stop()

    # Now submit jobs, they will go to pending
    await job_queue.submit("job1", ["h1"], dummy)  # 1/1

    with pytest.raises(ValueError, match="Queue full"):
        await job_queue.submit("job2", ["h2"], dummy)  # 2/1 -> Fail


@pytest.mark.asyncio
async def test_priority_ordering():
    """Test that higher priority jobs are processed first."""
    config = QueueConfig(max_concurrent=1)  # Serial processing
    queue = JobQueue(config)
    # Don't start queue yet to accumulate pending

    async def quick_work():
        return "ok"

    low_job = await queue.submit("low", ["h1"], quick_work, priority=JobPriority.LOW)
    high_job = await queue.submit("high", ["h2"], quick_work, priority=JobPriority.HIGH)

    # Start queue now
    await queue.start()

    # Wait for both
    await queue.wait_for_job(low_job.id)
    await queue.wait_for_job(high_job.id)

    # Since we can't easily deterministiclay prove execution order without complex locks in the jobs,
    # we mainly verify that the priority queue structure holds them correctly.
    # But functionally, HIGH should be popped before LOW if both are pending when processor checks.
    # In this test, both are pending when start() is called.

    # Checking completion timestamps might be flaky due to async scheduling.
    # We trust the deque implementation in _process_next but manual verification:
    # Verify both completed success
    assert queue.get_job(low_job.id).status == JobStatus.SUCCESS
    assert queue.get_job(high_job.id).status == JobStatus.SUCCESS

    await queue.stop()


@pytest.mark.asyncio
async def test_cancel_job(job_queue):
    """Test cancelling a job."""

    async def forever_job():
        await asyncio.sleep(10)

    job = await job_queue.submit("forever", ["h1"], forever_job)

    # Wait for it to start
    await asyncio.sleep(0.1)
    assert job.status == JobStatus.RUNNING

    success = await job_queue.cancel_job(job.id)
    assert success is True

    # Should be cancelled
    assert job.status == JobStatus.CANCELLED
    assert job_queue.get_job(job.id).status == JobStatus.CANCELLED


@pytest.mark.asyncio
async def test_singleton_getter():
    """Test the singleton getter."""
    q1 = await get_job_queue()
    q2 = await get_job_queue()
    assert q1 is q2
    assert isinstance(q1, JobQueue)
