from datetime import timedelta

import pytest
from app.security.manager import TokenExpiredError, create_access_token, decode_token


@pytest.mark.asyncio
async def test_create_and_decode_token():
    """
    Test basic token creation and decoding.
    """
    subject = "test_user_123"
    token = create_access_token(subject=subject)

    payload = decode_token(token)
    assert payload["sub"] == subject
    assert payload["type"] == "access"


@pytest.mark.asyncio
async def test_token_expiration():
    """
    Test that tokens actually expire.
    """
    subject = "expired_user"
    # Create a token that expired 1 second ago
    token = create_access_token(subject=subject, expires_delta=timedelta(minutes=-1))

    with pytest.raises(TokenExpiredError):
        decode_token(token)
