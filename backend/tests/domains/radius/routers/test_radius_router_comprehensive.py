# [2026-05-17] engineer@sistem.id
# CHANGE  : Replaced import_nas_csv with import_nas_bulk in comprehensive router tests.
# REASON  : Fix collection/import error due to renaming of the bulk import function in app.domains.radius.router.
# IMPACT  : pytest unit tests suite in backend.
# REF     : none

"""Refined Unit Tests for Radius Domain API Endpoints.
Ensuring correct mock behavior for sync and async methods.
"""

from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from app.domains.radius.router import (
    ChangeBandwidthRequest,
    SessionDisconnectRequest,
    change_session_bandwidth,
    check_all_nas_health,
    create_radius_user,
    disconnect_session,
    get_user_distribution,
    import_nas_bulk,
    import_users_csv,
)

pytestmark = pytest.mark.asyncio


@pytest.fixture
def mock_session():
    session = MagicMock()
    session.commit = AsyncMock()
    session.rollback = AsyncMock()
    session.close = AsyncMock()
    session.execute = AsyncMock()
    session.add = MagicMock()
    return session


async def test_check_all_nas_health(mock_session):
    with patch(
        "app.domains.radius.services.nas_health_service.nas_health_service.check_all_nas",
        new_callable=AsyncMock,
    ) as mock_health:
        mock_summary = MagicMock()
        mock_summary.model_dump.return_value = {"online": 1}
        mock_health.return_value = mock_summary
        result = await check_all_nas_health(session=mock_session)
        # result is StandardJSONResponse
        import json

        data = json.loads(result.body)
        assert data["status"] == "success"


async def test_disconnect_session_success(mock_session):
    with (
        patch(
            "app.domains.radius.router.radius_coa_service.send_disconnect_request",
            new_callable=AsyncMock,
            return_value=True,
        ),
        patch(
            # [2026-08-21] Endpoint resolves NAS via get_by_any_ip.
            "app.domains.radius.router.nas_service.get_by_any_ip",
            new_callable=AsyncMock,
        ) as mock_nas_get,
        patch(
            "app.domains.radius.router.audit_service.log_action",
            new_callable=AsyncMock,
        ),
    ):
        mock_nas_get.return_value = MagicMock(secret="password")
        # RadAcct lookup result: no open session for 'sid' (acct=None path).
        mock_res = MagicMock()
        mock_res.scalars.return_value.first.return_value = None
        mock_session.execute = AsyncMock(return_value=mock_res)
        req = SessionDisconnectRequest(nas_ip="1.1.1.1", username="testuser")
        user = MagicMock()
        ctx = MagicMock()
        result = await disconnect_session(
            session=mock_session,
            request=req,
            current_user=user,
            request_context=ctx,
        )
        import json

        data = json.loads(result.body)
        assert data["status"] == "success"


async def test_change_bandwidth_success(mock_session):
    with (
        patch(
            "app.domains.radius.router.radius_coa_service.change_bandwidth",
            new_callable=AsyncMock,
        ) as mock_bw,
        patch(
            # [2026-08-21] Endpoint resolves NAS via get_by_any_ip.
            "app.domains.radius.router.nas_service.get_by_any_ip",
            new_callable=AsyncMock,
        ) as mock_nas_get,
        patch(
            "app.domains.radius.router.audit_service.log_action",
            new_callable=AsyncMock,
        ),
    ):
        mock_nas_get.return_value = MagicMock(secret="password")
        mock_bw.return_value = True
        req = ChangeBandwidthRequest(
            username="user1",
            nas_ip="1.1.1.1",
            max_down_kbps=1000,
            max_up_kbps=500,
        )
        user = MagicMock()
        ctx = MagicMock()
        result = await change_session_bandwidth(
            session=mock_session,
            request=req,
            current_user=user,
            request_context=ctx,
        )
        import json

        data = json.loads(result.body)
        assert data["status"] == "success"


async def test_get_user_distribution(mock_session):
    # This one tests session.execute directly
    mock_result = MagicMock()
    mock_result.all.return_value = [("staff", 10)]
    mock_session.execute.return_value = mock_result

    result = await get_user_distribution(session=mock_session)
    import json

    data = json.loads(result.body)
    assert len(data["data"]) == 1
    assert data["data"][0]["name"] == "staff"


async def test_create_radius_user_success(mock_session):
    from app.domains.radius.schemas.radius_user import RadiusUserCreate

    user_in = RadiusUserCreate(username="newuser", password="password123")

    with (
        patch(
            "app.domains.radius.router.radius_service.create_user",
            new_callable=AsyncMock,
        ) as mock_create,
        patch(
            "app.domains.radius.router.audit_service.log_action",
            new_callable=AsyncMock,
        ),
    ):
        mock_create.return_value = MagicMock()
        user = MagicMock()
        ctx = MagicMock()
        result = await create_radius_user(
            session=mock_session,
            user_in=user_in,
            current_user=user,
            request_context=ctx,
        )
        assert result is not None


async def test_import_users_csv_real(mock_session):
    mock_file = MagicMock()
    mock_file.read = AsyncMock(return_value=b"username,password\nu1,p1")
    mock_file.filename = "users.csv"

    with (
        patch(
            "app.domains.radius.router.audit_service.log_action",
            new_callable=AsyncMock,
        ),
        patch(
            "app.domains.radius.services.import_service.import_service.import_users_from_csv",
            new_callable=AsyncMock,
        ),
    ):
        user = MagicMock()
        ctx = MagicMock()
        result = await import_users_csv(
            session=mock_session,
            file=mock_file,
            current_user=user,
            request_context=ctx,
        )
        assert result is not None


async def test_import_nas_csv_real(mock_session):
    mock_file = MagicMock()
    mock_file.read = AsyncMock(
        return_value=b"nasname,shortname,type,description,secret\nn1,n1,mikrotik,d1,s1",
    )
    mock_file.filename = "nas.csv"

    with (
        patch(
            "app.domains.radius.router.audit_service.log_action",
            new_callable=AsyncMock,
        ),
        patch(
            "app.domains.radius.services.nas_import_service.nas_import_service.import_nas_from_csv",
            new_callable=AsyncMock,
        ),
    ):
        user = MagicMock()
        ctx = MagicMock()
        result = await import_nas_bulk(
            session=mock_session,
            file=mock_file,
            current_user=user,
            request_context=ctx,
        )
        assert result is not None
