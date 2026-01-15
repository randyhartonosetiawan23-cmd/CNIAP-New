"""
Tests for Automation Domain Services.
- BackupService
- RollbackService
- ComplianceService
- AnsibleRunnerService
- AWXService
- ZTPService
- SchedulerService
- EscalationService
"""

import pytest
from unittest.mock import AsyncMock, MagicMock, patch
from datetime import datetime, UTC

# =============================================================================
# BackupService Tests
# =============================================================================


class TestBackupService:
    """Test cases for BackupService."""

    @pytest.fixture
    def backup_service(self):
        from app.domains.automation.services.backup_service import BackupService
        return BackupService()

    @pytest.fixture
    def mock_session(self):
        session = AsyncMock()
        session.execute = AsyncMock()
        session.commit = AsyncMock()
        session.rollback = AsyncMock()
        return session

    @pytest.mark.asyncio
    async def test_create_backup_success(self, backup_service, mock_session):
        """Test successful backup creation."""
        with patch.object(backup_service, 'nornir_service') as mock_nornir:
            mock_nornir.run_backup = AsyncMock(return_value={
                "status": "success",
                "config": "hostname device1\n..."
            })

            result = await backup_service.create_backup(
                mock_session,
                device_id=1,
                backup_type="running-config"
            )

            assert result is not None
            mock_nornir.run_backup.assert_called_once()

    @pytest.mark.asyncio
    async def test_create_backup_device_not_found(self, backup_service, mock_session):
        """Test backup creation when device is not found."""
        mock_session.execute.return_value.scalars.return_value.first.return_value = None

        with pytest.raises(ValueError, match="Device not found"):
            await backup_service.create_backup(
                mock_session,
                device_id=9999,
                backup_type="running-config"
            )

    @pytest.mark.asyncio
    async def test_create_backup_network_timeout(self, backup_service, mock_session):
        """Test backup creation with network timeout."""
        with patch.object(backup_service, 'nornir_service') as mock_nornir:
            mock_nornir.run_backup = AsyncMock(side_effect=TimeoutError("Connection timed out"))

            with pytest.raises(TimeoutError):
                await backup_service.create_backup(
                    mock_session,
                    device_id=1,
                    backup_type="running-config"
                )

    @pytest.mark.asyncio
    async def test_list_backups_with_pagination(self, backup_service, mock_session):
        """Test listing backups with pagination."""
        mock_backups = [MagicMock() for _ in range(10)]
        mock_session.execute.return_value.scalars.return_value.all.return_value = mock_backups[:5]

        backups = await backup_service.list_backups(
            mock_session,
            device_id=1,
            skip=0,
            limit=5
        )

        assert len(backups) == 5

    @pytest.mark.asyncio
    async def test_list_backups_empty(self, backup_service, mock_session):
        """Test listing backups when none exist."""
        mock_session.execute.return_value.scalars.return_value.all.return_value = []

        backups = await backup_service.list_backups(
            mock_session,
            device_id=1,
            skip=0,
            limit=10
        )

        assert backups == []


# =============================================================================
# RollbackService Tests
# =============================================================================


class TestRollbackService:
    """Test cases for RollbackService."""

    @pytest.fixture
    def rollback_service(self):
        from app.domains.automation.services.rollback_service import RollbackService
        return RollbackService()

    @pytest.fixture
    def mock_session(self):
        session = AsyncMock()
        session.execute = AsyncMock()
        session.commit = AsyncMock()
        return session

    @pytest.mark.asyncio
    async def test_rollback_success(self, rollback_service, mock_session):
        """Test successful rollback to previous config."""
        mock_backup = MagicMock()
        mock_backup.content = "hostname device1\n..."
        mock_backup.device_id = 1

        with patch.object(rollback_service, 'backup_service') as mock_backup_svc:
            mock_backup_svc.get_backup = AsyncMock(return_value=mock_backup)

            with patch.object(rollback_service, 'nornir_service') as mock_nornir:
                mock_nornir.push_config = AsyncMock(return_value={"status": "success"})

                result = await rollback_service.rollback_to_backup(
                    mock_session,
                    backup_id=1
                )

                assert result["status"] == "success"

    @pytest.mark.asyncio
    async def test_rollback_backup_not_found(self, rollback_service, mock_session):
        """Test rollback when backup doesn't exist."""
        with patch.object(rollback_service, 'backup_service') as mock_backup_svc:
            mock_backup_svc.get_backup = AsyncMock(return_value=None)

            with pytest.raises(ValueError, match="Backup not found"):
                await rollback_service.rollback_to_backup(
                    mock_session,
                    backup_id=9999
                )

    @pytest.mark.asyncio
    async def test_rollback_dry_run(self, rollback_service, mock_session):
        """Test rollback dry run (preview without applying)."""
        mock_backup = MagicMock()
        mock_backup.content = "hostname device1\n..."

        with patch.object(rollback_service, 'backup_service') as mock_backup_svc:
            mock_backup_svc.get_backup = AsyncMock(return_value=mock_backup)

            result = await rollback_service.rollback_to_backup(
                mock_session,
                backup_id=1,
                dry_run=True
            )

            assert "diff" in result
            assert result.get("applied") is False


# =============================================================================
# ComplianceService Tests
# =============================================================================


class TestComplianceService:
    """Test cases for ComplianceService."""

    @pytest.fixture
    def compliance_service(self):
        from app.domains.automation.services.compliance_service import ComplianceService
        return ComplianceService()

    @pytest.fixture
    def mock_session(self):
        return AsyncMock()

    @pytest.mark.asyncio
    async def test_run_compliance_check_all_pass(self, compliance_service, mock_session):
        """Test compliance check when all rules pass."""
        mock_device = MagicMock()
        mock_device.running_config = "hostname device1\naaa authentication\n..."

        with patch.object(compliance_service, 'get_device_config') as mock_get:
            mock_get.return_value = mock_device.running_config

            result = await compliance_service.run_compliance_check(
                mock_session,
                device_id=1,
                policy_id=1
            )

            assert result["status"] in ["compliant", "passed"]

    @pytest.mark.asyncio
    async def test_run_compliance_check_violations(self, compliance_service, mock_session):
        """Test compliance check detecting violations."""
        mock_device_config = "hostname device1\n! missing aaa"

        with patch.object(compliance_service, 'get_device_config') as mock_get:
            mock_get.return_value = mock_device_config

            with patch.object(compliance_service, 'get_policy_rules') as mock_rules:
                mock_rules.return_value = [
                    {"pattern": "aaa authentication", "required": True}
                ]

                result = await compliance_service.run_compliance_check(
                    mock_session,
                    device_id=1,
                    policy_id=1
                )

                assert result["status"] in ["non_compliant", "failed"]
                assert len(result.get("violations", [])) > 0

    @pytest.mark.asyncio
    async def test_bulk_compliance_check(self, compliance_service, mock_session):
        """Test running compliance check on multiple devices."""
        device_ids = [1, 2, 3, 4, 5]

        with patch.object(compliance_service, 'run_compliance_check') as mock_check:
            mock_check.return_value = {"status": "compliant"}

            results = await compliance_service.bulk_compliance_check(
                mock_session,
                device_ids=device_ids,
                policy_id=1
            )

            assert len(results) == 5
            assert mock_check.call_count == 5


# =============================================================================
# ZTPService Tests
# =============================================================================


class TestZTPService:
    """Test cases for ZTPService (Zero Touch Provisioning)."""

    @pytest.fixture
    def ztp_service(self):
        from app.domains.automation.services.ztp_service import ZTPService
        return ZTPService()

    @pytest.fixture
    def mock_session(self):
        return AsyncMock()

    @pytest.mark.asyncio
    async def test_process_discovery_dhcp(self, ztp_service, mock_session):
        """Test processing DHCP discovery event."""
        discovery_event = {
            "mac_address": "AA:BB:CC:DD:EE:FF",
            "ip_address": "10.0.0.50",
            "vendor_class": "Ruijie",
            "hostname": "new-switch"
        }

        with patch.object(ztp_service, 'provision_device') as mock_provision:
            mock_provision.return_value = {"status": "provisioned", "device_id": 100}

            result = await ztp_service.process_discovery(
                mock_session,
                event=discovery_event
            )

            assert result["status"] == "provisioned"
            mock_provision.assert_called_once()

    @pytest.mark.asyncio
    async def test_process_discovery_duplicate_mac(self, ztp_service, mock_session):
        """Test handling duplicate MAC address."""
        discovery_event = {
            "mac_address": "AA:BB:CC:DD:EE:FF",
            "ip_address": "10.0.0.50",
        }

        with patch.object(ztp_service, 'find_by_mac') as mock_find:
            mock_find.return_value = MagicMock(id=1)  # Device exists

            result = await ztp_service.process_discovery(
                mock_session,
                event=discovery_event
            )

            assert result["status"] in ["skipped", "already_exists"]

    @pytest.mark.asyncio
    async def test_generate_config_template(self, ztp_service, mock_session):
        """Test generating config from template."""
        device_info = {
            "hostname": "sw-floor1",
            "mgmt_ip": "10.0.0.100",
            "vlan_id": 100
        }

        config = await ztp_service.generate_config(
            template_name="basic_switch",
            device_info=device_info
        )

        assert "hostname sw-floor1" in config
        assert "10.0.0.100" in config


# =============================================================================
# AnsibleRunnerService Tests
# =============================================================================


class TestAnsibleRunnerService:
    """Test cases for AnsibleRunnerService."""

    @pytest.fixture
    def ansible_service(self):
        from app.domains.automation.services.ansible_runner_service import AnsibleRunnerService
        return AnsibleRunnerService()

    @pytest.mark.asyncio
    async def test_run_playbook_success(self, ansible_service):
        """Test running Ansible playbook successfully."""
        with patch('ansible_runner.run') as mock_run:
            mock_run.return_value = MagicMock(
                status='successful',
                rc=0,
                stats={'ok': 5, 'changed': 2, 'failed': 0}
            )

            result = await ansible_service.run_playbook(
                playbook="deploy_config.yml",
                inventory=["10.0.0.1", "10.0.0.2"],
                extra_vars={"config_version": "1.0"}
            )

            assert result["status"] == "successful"
            assert result["stats"]["failed"] == 0

    @pytest.mark.asyncio
    async def test_run_playbook_failure(self, ansible_service):
        """Test handling playbook failure."""
        with patch('ansible_runner.run') as mock_run:
            mock_run.return_value = MagicMock(
                status='failed',
                rc=1,
                stats={'ok': 3, 'changed': 1, 'failed': 2}
            )

            result = await ansible_service.run_playbook(
                playbook="deploy_config.yml",
                inventory=["10.0.0.1"]
            )

            assert result["status"] == "failed"
            assert result["stats"]["failed"] > 0

    @pytest.mark.asyncio
    async def test_run_playbook_with_vault(self, ansible_service):
        """Test running playbook with vault password."""
        with patch('ansible_runner.run') as mock_run:
            mock_run.return_value = MagicMock(status='successful', rc=0)

            result = await ansible_service.run_playbook(
                playbook="secure_config.yml",
                inventory=["10.0.0.1"],
                vault_password="secret123"
            )

            assert result["status"] == "successful"
            # Verify vault password was passed correctly
            call_kwargs = mock_run.call_args.kwargs
            assert "passwords" in call_kwargs or "vault_pass" in str(call_kwargs)


# =============================================================================
# EscalationService Tests
# =============================================================================


class TestEscalationService:
    """Test cases for EscalationService."""

    @pytest.fixture
    def escalation_service(self):
        from app.domains.automation.services.escalation_service import EscalationService
        return EscalationService()

    @pytest.fixture
    def mock_session(self):
        return AsyncMock()

    @pytest.mark.asyncio
    async def test_escalate_critical_alert(self, escalation_service, mock_session):
        """Test escalating critical alert to on-call."""
        alert = {
            "severity": "critical",
            "message": "Core switch down",
            "device_id": 1
        }

        with patch.object(escalation_service, 'send_notification') as mock_notify:
            mock_notify.return_value = True

            result = await escalation_service.escalate(
                mock_session,
                alert=alert
            )

            assert result["escalated"] is True
            mock_notify.assert_called()

    @pytest.mark.asyncio
    async def test_no_escalation_for_low_severity(self, escalation_service, mock_session):
        """Test that low severity alerts don't escalate."""
        alert = {
            "severity": "info",
            "message": "Config backup completed",
            "device_id": 1
        }

        result = await escalation_service.escalate(
            mock_session,
            alert=alert
        )

        assert result["escalated"] is False

    @pytest.mark.asyncio
    async def test_escalation_respects_quiet_hours(self, escalation_service, mock_session):
        """Test that escalation respects quiet hours setting."""
        alert = {
            "severity": "warning",
            "message": "High CPU usage",
            "device_id": 1
        }

        with patch.object(escalation_service, 'is_quiet_hours') as mock_quiet:
            mock_quiet.return_value = True

            result = await escalation_service.escalate(
                mock_session,
                alert=alert
            )

            # Should be deferred, not immediate escalation
            assert result.get("deferred", False) is True or result["escalated"] is False
