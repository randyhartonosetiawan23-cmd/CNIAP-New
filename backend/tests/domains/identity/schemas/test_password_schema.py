import pytest
from app.domains.identity.schemas.password_schema import (
    PasswordChangeRequest,
    PasswordResetConfirm,
    PasswordResetRequest,
)
from pydantic import ValidationError


def test_password_change_request_success():
    req = PasswordChangeRequest(
        current_password="OldPassword123!",
        new_password="NewStrongPassword1!",
        confirm_password="NewStrongPassword1!",
    )
    assert req.new_password.get_secret_value() == "NewStrongPassword1!"


def test_password_change_request_mismatch():
    with pytest.raises(
        ValidationError,
        match="Password baru dan konfirmasi tidak cocok",
    ):
        PasswordChangeRequest(
            current_password="OldPassword123!",
            new_password="NewStrongPassword1!",
            confirm_password="DifferentPassword1!",
        )


def test_password_strength_failures():
    # Too short
    with pytest.raises(
        ValidationError,
        match=r"should have at least 12 items|minimal 12 karakter",
    ):
        PasswordChangeRequest(
            current_password="Old",
            new_password="Short1!",
            confirm_password="Short1!",
        )
    # No uppercase
    with pytest.raises(ValidationError, match="mengandung huruf besar"):
        PasswordChangeRequest(
            current_password="Old",
            new_password="nouppercase123!",
            confirm_password="nouppercase123!",
        )
    # No lowercase
    with pytest.raises(ValidationError, match="mengandung huruf kecil"):
        PasswordChangeRequest(
            current_password="Old",
            new_password="NOLOWERCASE123!",
            confirm_password="NOLOWERCASE123!",
        )
    # No numbers
    with pytest.raises(ValidationError, match="mengandung angka"):
        PasswordChangeRequest(
            current_password="Old",
            new_password="NoNumbersHere!",
            confirm_password="NoNumbersHere!",
        )
    # No special chars
    with pytest.raises(ValidationError, match="karakter spesial"):
        PasswordChangeRequest(
            current_password="Old",
            new_password="NoSpecialChars123",
            confirm_password="NoSpecialChars123",
        )


def test_password_reset_request_sanitize():
    req = PasswordResetRequest(email_or_username="  USER@EXAMPLE.COM  ")
    assert req.email_or_username == "user@example.com"


def test_password_reset_request_injection():
    with pytest.raises(ValidationError, match="Input mengandung karakter tidak valid"):
        PasswordResetRequest(email_or_username="admin\n@example.com")


def test_password_reset_confirm_token_format():
    with pytest.raises(
        ValidationError,
        match=r"Format token tidak valid|at least 32 characters",
    ):
        PasswordResetConfirm(
            token="invalid token format! padding to 32 chars!!",  # length 43, contains space and !
            new_password="NewStrongPassword1!",
            confirm_password="NewStrongPassword1!",
        )


def test_password_reset_confirm_success():
    req = PasswordResetConfirm(
        token="valid-token-1234567890abcdef1234567890",
        new_password="NewStrongPassword1!",
        confirm_password="NewStrongPassword1!",
    )
    assert req.token == "valid-token-1234567890abcdef1234567890"


def test_password_reset_confirm_mismatch():
    with pytest.raises(
        ValidationError,
        match="Password baru dan konfirmasi tidak cocok",
    ):
        PasswordResetConfirm(
            token="valid-token-1234567890abcdef1234567890",
            new_password="NewStrongPassword1!",
            confirm_password="DifferentPassword1!",
        )
