import pytest
from unittest.mock import AsyncMock, MagicMock, patch

# Passthrough decorator to bypass TaskIQ during unit tests
def passthrough_task(*args, **kwargs):
    def decorator(func):
        func.original_func = func
        return func
    return decorator

# Patch the broker task decorator BEFORE importing the tasks
with patch("app.core.taskiq_broker.broker.task", side_effect=passthrough_task):
    from app.tasks.maintenance_tasks import (
        cleanup_expired_tokens_task,
        cleanup_old_audit_logs_task,
        cleanup_stale_jobs_task,
        sync_policy_engine_task,
        enforce_quotas_task
    )
    from app.tasks.zabbix_sync import sync_zabbix_status_task

class AsyncContextManagerMock:
    def __init__(self, value):
        self.value = value
    async def __aenter__(self): return self.value
    async def __aexit__(self, *args): pass

# =============================================================================
# SYSTEM MAINTENANCE (TOKENS & LOGS)
# =============================================================================
class TestTaskSystemMaintenance:
    @pytest.mark.asyncio
    @patch("app.tasks.maintenance_tasks.cache")
    @patch("app.tasks.maintenance_tasks.get_async_session")
    async def test_cleanup_tokens_success(self, mock_get_session, mock_cache):
        mock_cache.distributed_lock.return_value = AsyncContextManagerMock(True)
        mock_session = AsyncMock()
        mock_get_session.return_value = AsyncContextManagerMock(mock_session)
        mock_res = MagicMock(rowcount=5)
        mock_session.execute.return_value = mock_res
        
        result = await cleanup_expired_tokens_task()
        assert result["status"] == "success"
        assert result["deleted_count"] == 5


# =============================================================================
# DOMAIN SYNC (ZABBIX & POLICY)
# =============================================================================
class TestTaskDomainSync:
    @pytest.mark.asyncio
    async def test_sync_zabbix_status_success(self):
        mock_zabbix = AsyncMock()
        mock_zabbix.get_hosts_extended.return_value = []
        mock_session = AsyncMock()
        
        # Correctly mock SQLAlchemy result chaining
        mock_result = MagicMock()
        mock_result.scalars.return_value.all.return_value = []
        mock_session.execute.return_value = mock_result
        
        with (
            patch("app.tasks.zabbix_sync.ZabbixClient", return_value=mock_zabbix),
            patch("app.tasks.zabbix_sync.get_async_session") as mock_get_session,
        ):
            mock_get_session.return_value.__aenter__.return_value = mock_session
            res = await sync_zabbix_status_task()
            assert res["status"] == "success"

    @pytest.mark.asyncio
    @patch("app.tasks.maintenance_tasks.cache")
    @patch("app.tasks.maintenance_tasks.get_async_session")
    async def test_enforce_quotas_success(self, mock_get_session, mock_cache):
        mock_cache.distributed_lock.return_value = AsyncContextManagerMock(True)
        with patch("app.domains.radius.services.quota_service.quota_service") as mock_quota:
            mock_quota.enforce_quotas = AsyncMock(return_value={"disconnected": 2})
            result = await enforce_quotas_task()
            assert result["status"] == "success"
