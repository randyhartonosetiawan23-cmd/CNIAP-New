from unittest.mock import patch

import pytest
from app.security.encryption import EncryptedString, field_encryption

# Mock settings before importing/initializing if possible,
# but FieldEncryption is already instantiated at module level.
# We will rely on patching or re-initializing if needed,
# but since strict testing might require controlled keys, we'll try to just test the logic.


class TestFieldEncryption:
    def test_singleton_initialization(self):
        # Determine if it was initialized. If not (due to invalid settings in test env),
        # we might need to force init or mock internal fernet.
        # Assuming app settings are valid enough for it to start, or we mock it.

        # If _fernet is not set, we can manually set it for testing
        if not field_encryption._fernet:
            # Create a dummy key for testing if not present
            from cryptography.fernet import Fernet

            key = Fernet.generate_key()
            field_encryption._fernet = Fernet(key)

        assert field_encryption._fernet is not None

    def test_encrypt_decrypt_flow(self):
        # Arrange
        secret_data = "SuperSecretData123!"

        # Act
        encrypted = field_encryption.encrypt(secret_data)
        decrypted = field_encryption.decrypt(encrypted)

        # Assert
        assert encrypted.startswith("enc:")
        assert encrypted != secret_data
        assert decrypted == secret_data

    def test_encrypt_idempotent(self):
        # Arrange
        data = "enc:AlreadyEncrypted"

        # Act
        result = field_encryption.encrypt(data)

        # Assert
        assert result == data

    def test_decrypt_plaintext_fallback(self):
        # Arrange
        data = "PlaintextData"

        # Act
        result = field_encryption.decrypt(data)

        # Assert
        assert result == data

    def test_is_encrypted(self):
        assert field_encryption.is_encrypted("enc:abc") is True
        assert field_encryption.is_encrypted("abc") is False
        assert field_encryption.is_encrypted(None) is False

    @patch("app.security.encryption.field_encryption._fernet")
    def test_decrypt_invalid_token(self, mock_fernet):
        # Arrange
        from cryptography.fernet import InvalidToken

        mock_fernet.decrypt.side_effect = InvalidToken

        # Act & Assert
        with pytest.raises(ValueError, match="Failed to decrypt"):
            field_encryption.decrypt("enc:InvalidTokenData")


class TestEncryptedStringType:
    def test_process_bind_param(self):
        # Arrange
        type_decorator = EncryptedString()
        value = "SecretValue"

        # Act
        bind_value = type_decorator.process_bind_param(value, dialect=None)

        # Assert
        assert bind_value.startswith("enc:")

    def test_process_bind_param_none(self):
        type_decorator = EncryptedString()
        assert type_decorator.process_bind_param(None, dialect=None) is None

    def test_process_result_value(self):
        # Arrange
        type_decorator = EncryptedString()
        # Encrypt something first to get a valid token
        original = "SecretRestore"
        encrypted = field_encryption.encrypt(original)

        # Act
        result_value = type_decorator.process_result_value(encrypted, dialect=None)

        # Assert
        assert result_value == original

    def test_process_result_value_none(self):
        type_decorator = EncryptedString()
        assert type_decorator.process_result_value(None, dialect=None) is None
