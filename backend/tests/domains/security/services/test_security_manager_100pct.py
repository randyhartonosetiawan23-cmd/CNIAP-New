"""
Final test to achieve 100% coverage - testing hashlib.md4 success path (line 92)

This test mocks hashlib.new to simulate environments where MD4 is available,
ensuring complete code coverage even though this path is unreachable in OpenSSL 3.x.
"""

from unittest.mock import MagicMock, patch

import pytest
from app.security.manager import get_radius_nt_hash


class TestHashlibMD4SuccessPath:
    """Test the native hashlib.md4 success path for complete coverage."""

    @patch("app.security.manager.hashlib.new")
    def test_nt_hash_with_native_md4(self, mock_hashlib_new):
        """Test NT-Hash using native hashlib.md4 (line 92 coverage)."""
        # Create a mock MD4 hash object
        mock_md4 = MagicMock()
        mock_md4.hexdigest.return_value = "8846f7eaee8fb117ad06bdd830b7586c"

        # Make hashlib.new return our mock (simulating MD4 available)
        mock_hashlib_new.return_value = mock_md4

        password = "password"
        result = get_radius_nt_hash(password)

        # Verify hashlib.new was called with correct parameters
        mock_hashlib_new.assert_called_once()
        call_args = mock_hashlib_new.call_args
        assert call_args[0][0] == "md4"
        assert call_args[0][1] == password.encode("utf-16-le")
        assert call_args[1]["usedforsecurity"] is False

        # Verify result is uppercased
        assert result == "8846F7EAEE8FB117AD06BDD830B7586C"
        assert result.isupper()

    @patch("app.security.manager.hashlib.new")
    def test_nt_hash_native_md4_with_various_passwords(self, mock_hashlib_new):
        """Test native MD4 path with different password types."""
        mock_md4 = MagicMock()
        mock_md4.hexdigest.return_value = "abcdef1234567890"
        mock_hashlib_new.return_value = mock_md4

        test_passwords = [
            "",  # Empty
            "simple",  # Simple
            "P@ssw0rd!2026",  # Complex
            "密码🔐",  # Unicode
        ]

        for password in test_passwords:
            result = get_radius_nt_hash(password)
            # Should always uppercase the result
            assert result == "ABCDEF1234567890"
            assert result.isupper()


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
