"""
Ansible Local Runner Unit Tests.

Tests for ansible_runner service.
"""

from unittest.mock import AsyncMock, patch

import pytest
from app.domains.automation.services.ansible_runner_service import AnsibleRunnerService


@pytest.fixture
def ansible_service():
    """Create AnsibleRunnerService instance for testing."""
    return AnsibleRunnerService()


def test_service_availability_check(ansible_service):
    """Test service availability property."""
    # Service availability depends on ansible-runner being installed
    assert hasattr(ansible_service, "is_available")
    assert isinstance(ansible_service.is_available, bool)


@pytest.mark.asyncio
async def test_run_playbook_method_exists():
    """Test run_playbook method exists and is callable."""
    service = AnsibleRunnerService()
    assert hasattr(service, "run_playbook")
    assert callable(getattr(service, "run_playbook"))


@pytest.mark.asyncio  
async def test_backup_configs_mock():
    """Test backup_configs method exists."""
    service = AnsibleRunnerService()
    assert hasattr(service, "backup_configs")


@pytest.mark.asyncio
async def test_upgrade_firmware_mock():
    """Test upgrade_firmware method exists."""
    service = AnsibleRunnerService()
    assert hasattr(service, "upgrade_firmware")


def test_service_has_required_methods(ansible_service):
    """Verify service has all required methods."""
    required_methods = [
        "run_playbook",
        "backup_configs",
        "upgrade_firmware",
        "run_compliance_audit",  # Actual method name
    ]
    
    for method in required_methods:
        assert hasattr(ansible_service, method), f"Missing method: {method}"
