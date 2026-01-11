from unittest.mock import AsyncMock, MagicMock, patch

import pytest

# Hardcode or mock settings if needed, but import should work
from app.core.config import settings
from app.domains.system.services.feature_service import feature_service
from app.services.backup_service import backup_service
from app.services.email_service import email_service
from sqlalchemy.ext.asyncio import AsyncSession

# ==============================================================================
# BACKUP SERVICE TESTS
# ==============================================================================


@pytest.fixture
def mock_backup_dir(tmp_path):
    with patch("app.services.backup_service.BACKUP_DIR", tmp_path):
        yield tmp_path


@pytest.mark.asyncio
async def test_create_db_snapshot_success(mock_backup_dir):
    """Test successful DB backup."""
    # Mock subprocess
    mock_proc = MagicMock()
    mock_proc.communicate = AsyncMock(return_value=(b"", b""))
    mock_proc.returncode = 0

    with patch("asyncio.create_subprocess_exec", new_callable=AsyncMock) as mock_exec:
        mock_exec.return_value = mock_proc

        # Mock datetime to produce deterministic filename
        with patch("app.services.backup_service.datetime") as mock_dt:
            # We must be careful to keep UTC const
            mock_dt.now.return_value.strftime.return_value = "FIXED_TIME"

            # Create the file that the service expects
            # Service looks in BACKUP_DIR (which is mock_backup_dir)
            # Default DB name usually "campus_nms"
            tgt_db = settings.POSTGRES_DB
            filename = f"backup_{tgt_db}_FIXED_TIME.sql"

            (mock_backup_dir / filename).write_text("dummy content")

            result = await backup_service.create_db_snapshot()

        assert result["status"] == "success", f"Backup failed: {result.get('error')}"
        assert result["filename"] == filename


@pytest.mark.asyncio
async def test_list_backups(mock_backup_dir):
    """Test listing backups."""
    # Create dummy files
    p1 = mock_backup_dir / "backup_db_20230101_000000.sql"
    p1.write_text("content")

    backups = backup_service.list_backups()
    assert len(backups) == 1
    assert backups[0]["filename"] == "backup_db_20230101_000000.sql"


# ==============================================================================
# EMAIL SERVICE TESTS
# ==============================================================================


@patch("app.services.email_service.EmailConfig.is_configured", return_value=True)
@patch("smtplib.SMTP")
def test_send_email_success(mock_smtp, mock_configured):
    """Test sending email wraps smtplib correctly."""
    smtp_instance = mock_smtp.return_value.__enter__.return_value

    success = email_service.send_email(
        to="test@example.com",
        subject="Test Subject",
        body="Body",
        cc=["cc@example.com"],
    )

    assert success is True
    smtp_instance.sendmail.assert_called_once()


@patch("app.services.email_service.EmailConfig.is_configured", return_value=False)
def test_send_email_not_configured(mock_configured):
    """Test email skips if not configured."""
    success = email_service.send_email("to", "sub", "body")
    assert success is False


@patch("app.services.email_service.EmailConfig.is_configured", return_value=True)
@patch("smtplib.SMTP")
def test_send_alert_notification(mock_smtp, mock_configured):
    """Test alert notification formatting."""
    smtp_instance = mock_smtp.return_value.__enter__.return_value

    success = email_service.send_alert_notification(
        to="admin@example.com",
        alert_title="High CPU",
        severity="high",
        host="server-01",
        details={"cpu": "99%"},
    )

    assert success is True
    # Check if sendmail called
    args, _ = smtp_instance.sendmail.call_args
    msg_str = args[2]
    # Header is encoded, so hard to check exact emoji subject.
    # Check body content instead which is safer.
    assert "Severity: HIGH" in msg_str
    assert "Alert: High CPU" in msg_str


# ==============================================================================
# FEATURE SERVICE TESTS
# ==============================================================================


@pytest.mark.asyncio
async def test_feature_service_flow(db_session: AsyncSession):
    """Test feature seeding, toggling, and caching."""
    # 1. Seed
    res = await feature_service.seed_features(db_session)
    assert res["created"] >= 0

    # 2. Get Features (ensure some exist from FEATURE_REGISTRY)
    # If no registry, we might need to mock FEATURE_REGISTRY or add one manually
    from app.domains.system.models.feature_flag import FEATURE_REGISTRY

    if not FEATURE_REGISTRY:
        # Mock registry if empty (unlikely in real app)
        pass

    features = await feature_service.get_all(db_session)

    # 3. Toggle
    if features:
        feat = features[0]
        # Skip if core (cannot disable)
        if feat.is_core:
            # Try disable core
            success, msg = await feature_service.toggle(
                db_session, feat.name, False, "admin"
            )
            assert not success
            assert "Core feature" in msg
        else:
            # Toggle normal
            new_state = not feat.is_enabled
            success, msg = await feature_service.toggle(
                db_session, feat.name, new_state, "admin"
            )
            assert success
            assert await feature_service.is_enabled(db_session, feat.name) == new_state

            # Check Cache
            assert feature_service._feature_cache[feat.name] == new_state


@pytest.mark.asyncio
async def test_feature_cache_loading(db_session: AsyncSession):
    """Test cache invalidation and reloading."""
    feature_service.invalidate_cache()
    assert feature_service._cache_loaded is False

    # Accessing is_enabled should trigger load
    # We need at least one feature
    await feature_service.seed_features(db_session)

    is_on = await feature_service.is_enabled(db_session, "non_existent_feature")
    # Default is True for non_existent
    assert is_on is True

    assert feature_service._cache_loaded is True
