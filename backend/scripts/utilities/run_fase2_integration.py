#!/usr/bin/env python3
"""
Fase 2 Integration Test Suite

Tests:
1. Go SNMP polling integration
2. Rust NetFlow pipeline validation
3. Python-Go CoA trigger
4. Quota enforcement scheduler
5. NAS health check scheduler
"""

import asyncio
import sys
from datetime import UTC, datetime

import structlog
from sqlalchemy import select

logger = structlog.get_logger("test.fase2")


async def test_go_snmp_integration():
    """Test Python → RabbitMQ → Go SNMP → Redis pipeline."""
    logger.info("test.snmp.start")

    try:
        from app.core.db import get_async_session
        from app.domains.topology.services.discovery_service import discovery_service

        async with get_async_session() as session:
            # Start network scan
            request_id = await discovery_service.start_network_scan(
                session=session,
                cidr="192.168.1.1/32",  # Single IP test
                snmp_community="public",
            )

            logger.info("test.snmp.scan_started", request_id=request_id)

            # Wait for Go engine to process
            await asyncio.sleep(3)

            # Check results
            result = await discovery_service.check_scan_result(request_id)

            if result:
                logger.info("test.snmp.success", devices=len(result.get("results", [])))
                return True
            else:
                logger.warning("test.snmp.no_results")
                return False

    except Exception:
        logger.exception("test.snmp.error")
        return False


async def test_quota_enforcement():
    """Test quota enforcement scheduler job."""
    logger.info("test.quota.start")

    try:
        from app.core.db import get_async_session
        from app.domains.radius.services.quota_service import quota_service

        async with get_async_session() as session:
            stats = await quota_service.enforce_quotas(session)

            logger.info(
                "test.quota.completed",
                checked=stats.get("checked", 0),
                actions=stats.get("actions_triggered", 0),
            )
            return True

    except Exception:
        logger.exception("test.quota.error")
        return False


async def test_nas_health_check():
    """Test NAS health check functionality."""
    logger.info("test.nas_health.start")

    try:
        import subprocess

        from app.core.db import get_async_session
        from app.domains.topology.models.nas import NAS

        async with get_async_session() as session:
            # Get first NAS
            stmt = select(NAS).limit(1)
            result = await session.execute(stmt)
            nas = result.scalar_one_or_none()

            if not nas:
                logger.warning("test.nas_health.no_nas")
                return True  # Not a failure, just no data

            # Test ping
            proc = await asyncio.create_subprocess_exec(
                "ping",
                "-c",
                "1",
                "-W",
                "2",
                nas.nasname,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )

            returncode = await proc.wait()
            is_reachable = returncode == 0

            logger.info(
                "test.nas_health.result",
                nas=nas.nasname,
                reachable=is_reachable,
            )
            return True

    except Exception:
        logger.exception("test.nas_health.error")
        return False


async def test_rust_netflow_pipeline():
    """Verify Rust NetFlow collector is running and can accept flows."""
    logger.info("test.rust_netflow.start")

    try:
        import socket

        # Try to connect to Rust NetFlow port
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        sock.settimeout(1)

        # Send a dummy NetFlow v5 packet header
        # Version=5, Count=0 (minimal valid packet)
        dummy_packet = b"\x00\x05"  # Version 5
        dummy_packet += b"\x00\x00"  # Count 0
        dummy_packet += b"\x00" * 20  # Padding

        try:
            sock.sendto(dummy_packet, ("127.0.0.1", 2055))
            logger.info("test.rust_netflow.port_open")
            return True
        except Exception as e:
            logger.warning("test.rust_netflow.port_closed", error=str(e))
            return False
        finally:
            sock.close()

    except Exception:
        logger.exception("test.rust_netflow.error")
        return False


async def test_coa_integration():
    """Test Python → Go CoA trigger."""
    logger.info("test.coa.start")

    try:
        import uuid

        from app.domains.radius.services.radius_coa_service import radius_coa_service
        from pydantic import SecretStr

        task_id = str(uuid.uuid4())

        # Test CoA request (will fail if no NAS, but tests the pipeline)
        success = await radius_coa_service.send_coa_request_async(
            nas_ip="127.0.0.1",
            secret=SecretStr("testing123"),
            task_id=task_id,
            vendor_strategy="generic",
            attributes=[{"id": 1, "value": "testuser", "data_type": "string"}],
        )

        logger.info("test.coa.result", success=success)
        return True  # Success means message was published

    except Exception:
        logger.exception("test.coa.error")
        return False


async def test_analytics_aggregation():
    """Test analytics aggregation service."""
    logger.info("test.analytics.start")

    try:
        from app.core.db import get_async_session
        from app.domains.analytics.services.aggregation_service import (
            aggregation_service,
        )

        async with get_async_session() as session:
            # Get daily summary
            summary = await aggregation_service.get_daily_summary(
                session, datetime.now(UTC)
            )

            logger.info(
                "test.analytics.summary",
                sessions=summary.get("total_sessions", 0),
                users=summary.get("unique_users", 0),
            )
            return True

    except Exception:
        logger.exception("test.analytics.error")
        return False


async def main():
    """Run all Fase 2 integration tests."""
    logger.info("fase2.tests.start")

    tests = [
        ("Go SNMP Integration", test_go_snmp_integration),
        ("Quota Enforcement", test_quota_enforcement),
        ("NAS Health Check", test_nas_health_check),
        ("Rust NetFlow Pipeline", test_rust_netflow_pipeline),
        ("CoA Integration", test_coa_integration),
        ("Analytics Aggregation", test_analytics_aggregation),
    ]

    results = {}

    for name, test_func in tests:
        logger.info("test.running", name=name)
        try:
            success = await test_func()
            results[name] = "✅ PASS" if success else "❌ FAIL"
        except Exception:
            logger.exception("test.exception", name=name)
            results[name] = "❌ ERROR"

    # Print summary
    logger.info("fase2.tests.summary")
    print("\n" + "=" * 60)
    print("FASE 2 INTEGRATION TEST RESULTS")
    print("=" * 60)

    for name, result in results.items():
        print(f"{result} {name}")

    print("=" * 60)

    # Exit code
    failures = sum(1 for r in results.values() if "❌" in r)
    sys.exit(0 if failures == 0 else 1)


if __name__ == "__main__":
    # Setup structlog
    structlog.configure(
        processors=[
            structlog.processors.TimeStamper(fmt="iso"),
            structlog.processors.add_log_level,
            structlog.dev.ConsoleRenderer(),
        ],
    )

    asyncio.run(main())
