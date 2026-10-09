from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest
from app.db import base  # noqa: F401
from app.domains.radius.models import RadCheck
from app.domains.radius.services.radius_service import RadiusService
from sqlalchemy import create_engine, text


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.mark.anyio
async def test_counts_open_accounting_only_and_excludes_unrequested_users():
    """Execute the actual aggregation against isolated in-memory accounting."""
    engine = create_engine("sqlite://")
    with engine.connect() as connection:
        connection.execute(
            text("CREATE TABLE radacct (username TEXT, acctstoptime TEXT)"),
        )
        connection.execute(
            text("INSERT INTO radacct VALUES (:username, :stop)"),
            [
                {"username": "operator", "stop": None},
                {"username": "operator", "stop": None},
                {"username": "operator", "stop": "2026-10-08"},
                {"username": "guest_aabb", "stop": None},
                {"username": "outside", "stop": None},
            ],
        )
        execute = AsyncMock(side_effect=connection.execute)
        session = SimpleNamespace(
            connection=AsyncMock(return_value=SimpleNamespace(execute=execute)),
        )
        counts = await RadiusService()._get_open_session_counts(
            session, ["operator", "guest_aabb", "no_sessions"],
        )
        assert counts == {"operator": 2, "guest_aabb": 1}
        assert execute.await_count == 1
    engine.dispose()


@pytest.mark.anyio
async def test_empty_registry_does_not_query_accounting():
    session = SimpleNamespace(connection=AsyncMock())
    assert await RadiusService()._get_open_session_counts(session, []) == {}
    session.connection.assert_not_awaited()


@pytest.mark.anyio
async def test_bulk_projection_uses_accounting_without_redis_round_trips():
    service = RadiusService()
    service._get_open_session_counts = AsyncMock(return_value={"operator": 3})
    checks = [
        RadCheck(id=1, username="operator", attribute="Cleartext-Password", op=":=", value="fixture"),
        RadCheck(id=2, username="guest_aabb", attribute="Cleartext-Password", op=":=", value="fixture"),
    ]
    fetch = AsyncMock(side_effect=[
        SimpleNamespace(all=lambda: checks),
        SimpleNamespace(all=list),
        SimpleNamespace(all=list),
        SimpleNamespace(all=list),
    ])
    with (
        patch("app.domains.radius.services.radius_service._exec_model", fetch),
        patch("app.domains.radius.services.quota_service.quota_service.get_bulk_usage_metrics", AsyncMock(return_value={})),
        patch("redis.asyncio.from_url") as redis_client,
    ):
        users = await service.get_users_details_bulk(None, ["operator", "guest_aabb"])
    assert {user.username: user.active_sessions for user in users} == {"operator": 3, "guest_aabb": 0}
    redis_client.assert_not_called()
    service._get_open_session_counts.assert_awaited_once_with(None, ["operator", "guest_aabb"])


@pytest.mark.anyio
async def test_initial_registry_slice_has_deterministic_username_order():
    from app.domains.radius.router import read_radius_users

    engine = create_engine("sqlite://")
    with engine.connect() as connection:
        connection.execute(text("CREATE TABLE radcheck (username TEXT)"))
        connection.execute(
            text("INSERT INTO radcheck VALUES (:username)"),
            [{"username": value} for value in ["zeta", "alpha", "middle", "alpha"]],
        )
        session = SimpleNamespace(execute=AsyncMock(side_effect=connection.execute))
        with patch("app.domains.radius.router.radius_service.get_users_details_bulk", AsyncMock(return_value=[])) as project:
            await read_radius_users(session=session, skip=0, limit=2)
            project.assert_awaited_once_with(session, usernames=["alpha", "middle"])
    engine.dispose()
