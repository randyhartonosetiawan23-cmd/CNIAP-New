import pytest
from unittest.mock import AsyncMock, MagicMock, patch
from app.security.encryption import field_encryption, EncryptedString
from app.security.pwned_check import is_password_pwned
from app.security.zero_trust import (
    sanitize_string,
    detect_sql_injection,
    detect_xss,
    detect_path_traversal,
    detect_command_injection,
    validate_input,
    validate_ip_address,
    validate_mac_address,
    validate_username,
    validate_email
)

# =============================================================================
# ENCRYPTION & PWNED CHECK
# =============================================================================
class TestSecurityCrypto:
    def test_encrypt_decrypt_cycle(self):
        plaintext = "secret-123"
        encrypted = field_encryption.encrypt(plaintext)
        assert encrypted.startswith("enc:")
        assert field_encryption.decrypt(encrypted) == plaintext

    @pytest.mark.asyncio
    async def test_pwned_check_logic(self):
        # We mock the external API call for pwned check
        with patch("app.security.pwned_check.httpx.AsyncClient.get") as mock_get:
            # HIBP returns suffix:count
            mock_get.return_value = MagicMock(status_code=200, text="605701977F0025A511874DF6F4DD81B09D1:10")
            # SHA1 of "password123" is 7C4A8D09CA3762AF61E59520943DC26494F8941B
            # Prefix: 7C4A8, Suffix: D09CA3762AF61E59520943DC26494F8941B
            # Let's mock a payload that matches our input
            import hashlib
            sha1 = hashlib.sha1(b"password123").hexdigest().upper()
            suffix = sha1[5:]
            mock_get.return_value.text = f"{suffix}:10"
            
            pwned = await is_password_pwned("password123")
            assert pwned is True


class TestEncryptionMigration:
    @pytest.mark.asyncio
    async def test_migrate_nas_secrets(self):
        from app.security.encryption import migrate_nas_secrets_to_encrypted
        
        # Mock session and result
        mock_session = AsyncMock()
        mock_result = MagicMock()
        mock_result.fetchall.return_value = [
            MagicMock(id=1, nasname="nas1", secret="plain123"),
            # Already encrypted
            MagicMock(id=2, nasname="nas2", secret="enc:gAAAAAB..."),
        ]
        mock_session.execute.return_value = mock_result
        
        with patch("app.core.db.get_async_session", return_value=MagicMock(__aenter__=AsyncMock(return_value=mock_session))):
            stats = await migrate_nas_secrets_to_encrypted()
            assert stats["total"] == 2
            assert stats["encrypted"] == 1
            assert stats["already_encrypted"] == 1
            # Verify update was called for plain secret
            assert mock_session.execute.call_count >= 2



# =============================================================================
# ZERO TRUST INPUT VALIDATION
# =============================================================================
class TestSecurityZeroTrust:
    def test_sanitize_string(self):
        assert sanitize_string("  hello\x00world  ") == "helloworld"

    @pytest.mark.parametrize("payload", ["DROP TABLE users", "admin' --"])
    def test_detect_sql_injection(self, payload):
        assert detect_sql_injection(payload) is True

    @pytest.mark.parametrize("payload", ["<script>alert(1)</script>", "javascript:alert(1)"])
    def test_detect_xss(self, payload):
        assert detect_xss(payload) is True

    @pytest.mark.parametrize("payload", ["../../etc/passwd", "..\\windows\\system32"])
    def test_detect_path_traversal(self, payload):
        assert detect_path_traversal(payload) is True

    @pytest.mark.parametrize("payload", ["; rm -rf /", "`id`", "&& ls", "$(whoami)", "${USER}"])
    def test_detect_command_injection(self, payload):
        assert detect_command_injection(payload) is True

    def test_validate_mac_address(self):
        from app.security.zero_trust import validate_mac_address
        assert validate_mac_address("00:11:22:33:44:55") is True
        assert validate_mac_address("00-11-22-33-44-55") is True
        assert validate_mac_address("invalid") is False

    def test_validate_username(self):
        from app.security.zero_trust import validate_username
        valid, _ = validate_username("admin.user")
        assert valid is True
        valid, err = validate_username("a") # too short
        assert valid is False
        assert "at least 3 characters" in err

    def test_validate_email(self):
        from app.security.zero_trust import validate_email
        valid, _ = validate_email("test@example.com")
        assert valid is True
        valid, _ = validate_email("invalid-email")
        assert valid is False

    def test_secure_input_mixin(self):
        from app.security.zero_trust import SecureInputMixin
        class TestModel(SecureInputMixin):
            name: str
        
        m = TestModel(name="  clean  ")
        assert m.name == "clean" # check str_strip_whitespace

    def test_detect_injection_empty(self):
        assert detect_sql_injection("") is False
        assert detect_xss("") is False
        assert detect_path_traversal("") is False
        assert detect_command_injection("") is False

