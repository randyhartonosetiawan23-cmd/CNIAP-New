"""
Unit tests for security.py.

Tests:
- Device name validation
- Command injection prevention
- Config validation
- Output sanitization
- Credential masking
"""

from __future__ import annotations

import pytest
from app.domains.automation.services.security import (
    BLOCKED_COMMANDS,
    SecureBackupRequest,
    SecureCommandRequest,
    SecurePushRequest,
    mask_credentials,
    sanitize_output,
    validate_command,
    validate_config,
    validate_device_name,
)

# ==============================================================================
# DEVICE NAME VALIDATION TESTS
# ==============================================================================


class TestValidateDeviceName:
    """Test device name validation."""

    def test_valid_names(self) -> None:
        """Valid device names should pass."""
        valid_names = [
            "switch1",
            "sw-lobby-01",
            "router_core",
            "AP.floor3",
            "MK-RB750Gr3",
        ]
        for name in valid_names:
            is_valid, error = validate_device_name(name)
            assert is_valid, f"'{name}' should be valid: {error}"

    def test_empty_name(self) -> None:
        """Empty name should fail."""
        is_valid, error = validate_device_name("")
        assert not is_valid
        assert "empty" in error.lower()

    def test_too_long(self) -> None:
        """Name over 64 chars should fail."""
        long_name = "a" * 65
        is_valid, error = validate_device_name(long_name)
        assert not is_valid
        assert "long" in error.lower()

    def test_invalid_characters(self) -> None:
        """Names with invalid chars should fail."""
        invalid_names = [
            "switch;rm -rf",
            "device|cat /etc/passwd",
            "test$var",
            "name with space",
        ]
        for name in invalid_names:
            is_valid, _ = validate_device_name(name)
            assert not is_valid, f"'{name}' should be invalid"


# ==============================================================================
# COMMAND VALIDATION TESTS
# ==============================================================================


class TestValidateCommand:
    """Test command injection prevention."""

    def test_safe_commands(self) -> None:
        """Safe commands should pass."""
        safe_commands = [
            "show version",
            "show interfaces status",
            "show running-config interface vlan 10",
            "display current-configuration",
        ]
        for cmd in safe_commands:
            is_valid, error = validate_command(cmd)
            assert is_valid, f"'{cmd}' should be valid: {error}"

    def test_blocked_commands(self) -> None:
        """Dangerous commands should be blocked."""
        for blocked in list(BLOCKED_COMMANDS)[:5]:  # Test first 5
            is_valid, error = validate_command(blocked)
            assert not is_valid, f"'{blocked}' should be blocked"
            assert "blocked" in error.lower()

    def test_shell_metacharacters(self) -> None:
        """Shell metacharacters should be blocked."""
        dangerous_commands = [
            "show version; rm -rf /",
            "show ip | cat /etc/passwd",
            "show $(whoami)",
            "show `id`",
        ]
        for cmd in dangerous_commands:
            is_valid, _error = validate_command(cmd)
            assert not is_valid, f"'{cmd}' should be blocked"

    def test_too_long(self) -> None:
        """Commands over 500 chars should fail."""
        long_cmd = "show " + "a" * 500
        is_valid, error = validate_command(long_cmd)
        assert not is_valid
        assert "long" in error.lower()


# ==============================================================================
# CONFIG VALIDATION TESTS
# ==============================================================================


class TestValidateConfig:
    """Test configuration validation."""

    def test_safe_config(self) -> None:
        """Safe configuration should pass."""
        config = """
interface GigabitEthernet0/1
 description Uplink to Core
 ip address 10.0.0.1 255.255.255.0
 no shutdown
"""
        is_valid, error = validate_config(config)
        assert is_valid, f"Config should be valid: {error}"

    def test_blocked_patterns(self) -> None:
        """Config with dangerous patterns as standalone lines should fail."""
        dangerous_config = "write erase"
        is_valid, error = validate_config(dangerous_config)
        assert not is_valid
        assert "blocked" in error.lower()

    def test_too_large(self) -> None:
        """Config over 64KB should fail."""
        large_config = "!" * 70000
        is_valid, error = validate_config(large_config)
        assert not is_valid
        assert "large" in error.lower()


# ==============================================================================
# OUTPUT SANITIZATION TESTS
# ==============================================================================


class TestSanitizeOutput:
    """Test output sanitization."""

    def test_truncation(self) -> None:
        """Long output should be truncated."""
        long_output = "x" * 20000
        result = sanitize_output(long_output, max_length=1000)
        assert len(result) < 2000
        assert "TRUNCATED" in result

    def test_password_masking(self) -> None:
        """Passwords should be masked."""
        output = "username admin password cisco123"
        result = sanitize_output(output)
        assert "cisco123" not in result
        assert "password ********" in result

    def test_preserves_safe_output(self) -> None:
        """Safe output should be preserved."""
        output = "GigabitEthernet0/1 is up, line protocol is up"
        result = sanitize_output(output)
        assert result == output


# ==============================================================================
# CREDENTIAL MASKING TESTS
# ==============================================================================


class TestMaskCredentials:
    """Test credential masking in dicts."""

    def test_masks_password_keys(self) -> None:
        """Keys containing 'password' should be masked."""
        data = {"username": "admin", "password": "secret123"}
        result = mask_credentials(data)
        assert result["username"] == "admin"
        assert result["password"] == "********"

    def test_masks_nested(self) -> None:
        """Nested dicts should also be masked."""
        data = {
            "device": "sw1",
            "credentials": {
                "ssh_password": "secret",
                "api_token": "abc123",
            },
        }
        result = mask_credentials(data)
        creds = result["credentials"]
        assert isinstance(creds, dict)
        assert creds["ssh_password"] == "********"
        assert creds["api_token"] == "********"


# ==============================================================================
# PYDANTIC MODEL TESTS
# ==============================================================================


class TestSecureRequestModels:
    """Test secure Pydantic request models."""

    def test_secure_backup_request_valid(self) -> None:
        """Valid backup request should work."""
        req = SecureBackupRequest(device_name="switch1")
        assert req.device_name == "switch1"

    def test_secure_backup_request_invalid(self) -> None:
        """Invalid device name should raise."""
        with pytest.raises(ValueError):
            SecureBackupRequest(device_name="switch;rm -rf")

    def test_secure_command_request_blocked(self) -> None:
        """Blocked command should raise."""
        with pytest.raises(ValueError):
            SecureCommandRequest(device_name="switch1", command="reload")

    def test_secure_push_request_valid(self) -> None:
        """Valid push request should work."""
        req = SecurePushRequest(
            device_name="switch1",
            config="interface vlan 10\n description Test",
            dry_run=True,
        )
        assert req.dry_run is True
