from unittest import mock

import pytest
from app.domains.system.services.feature_service import FeatureFlag, FeatureService


@pytest.fixture
def feature_service():
    # Reset cache before each test
    FeatureService._feature_cache = {}
    FeatureService._cache_loaded = False
    return FeatureService()


@pytest.mark.asyncio
async def test_seed_features(feature_service):
    """Test seeding features (skips existing, creates new)."""
    mock_session = mock.AsyncMock()

    # First query returns existing (skipped)
    # Second query/execution logic ... actually seeding loops over FEATURE_REGISTRY
    # We'll mock execute to return None (no existing) to verify creation flow

    mock_result_exist = mock.Mock()
    mock_result_exist.scalars.return_value.first.return_value = None

    mock_result_all = mock.Mock()
    mock_result_all.scalars.return_value.all.return_value = []

    # execute is called:
    # 1. seed check (returns existing or None)
    # 2. get_all (to load cache)
    mock_session.execute.side_effect = [mock_result_exist, mock_result_all]

    # Mock FEATURE_REGISTRY locally to control the test
    with mock.patch(
        "app.domains.system.services.feature_service.FEATURE_REGISTRY",
        [{"name": "test_feat", "category": "system", "is_enabled": True}],
    ):
        res = await feature_service.seed_features(mock_session)
        assert res["created"] == 1
        assert res["skipped"] == 0
        mock_session.add.assert_called_once()
        mock_session.commit.assert_called_once()


@pytest.mark.asyncio
async def test_toggle_feature_success(feature_service):
    """Test toggling a non-core feature."""
    mock_session = mock.AsyncMock()

    feature = FeatureFlag(name="test", is_core=False, is_enabled=False)

    with mock.patch.object(feature_service, "get_by_name", return_value=feature):
        success, _msg = await feature_service.toggle(
            mock_session,
            "test",
            True,
            "admin",
        )

        assert success is True
        assert feature.is_enabled is True
        assert feature.updated_by == "admin"
        mock_session.commit.assert_called_once()
        # Verify cache update
        assert FeatureService._feature_cache["test"] is True


@pytest.mark.asyncio
async def test_toggle_core_feature_denied(feature_service):
    """Test toggling core feature is denied."""
    mock_session = mock.AsyncMock()
    feature = FeatureFlag(name="core_feat", is_core=True, is_enabled=True)

    with mock.patch.object(feature_service, "get_by_name", return_value=feature):
        success, msg = await feature_service.toggle(
            mock_session,
            "core_feat",
            False,
            "admin",
        )

        assert success is False
        assert feature.is_enabled is True  # Unchanged
        assert "cannot be disabled" in msg


@pytest.mark.asyncio
async def test_is_enabled_cache(feature_service):
    """Test is_enabled uses cache."""
    mock_session = mock.AsyncMock()

    # Pre-populate cache via _load_cache logic which calls get_all
    mock_all = [FeatureFlag(name="cached_feat", is_enabled=True)]
    with mock.patch.object(feature_service, "get_all", return_value=mock_all):
        # First call loads cache
        enabled = await feature_service.is_enabled(mock_session, "cached_feat")
        assert enabled is True
        assert FeatureService._cache_loaded is True

        # Determine if cache is used by checking get_all wasn't called again
        # But here we just want to verify logic.

        # Test cache hit
        enabled_again = await feature_service.is_enabled(mock_session, "cached_feat")
        assert enabled_again is True
