# ==============================================================================
# Tests: RADIUS Domain Models - CNIAP Enterprise v0.9
# ==============================================================================

from typing import TYPE_CHECKING

import pytest
from app.domains.radius.models.radius_models import (
    Nas,
    NasType,
    RadCheck,
    RadReply,
)
from pydantic import ValidationError
from sqlalchemy.exc import IntegrityError

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession


class TestRadiusCoreModels:
    """Test suite for core FreeRADIUS Auth tables."""

    @pytest.mark.asyncio
    async def test_radcheck_create_and_unique_constraint(
        self,
        db_session: AsyncSession,
    ) -> None:
        """Test: RadCheck creation and (username, attribute, op) uniqueness."""
        rc1 = RadCheck(
            username="user_test",
            attribute="Cleartext-Password",
            op=":=",
            value="secret123",
            comment="Initial password",
        )
        db_session.add(rc1)
        await db_session.commit()
        await db_session.refresh(rc1)

        assert rc1.id is not None
        assert rc1.username == "user_test"

        # Duplicate should fail
        rc2 = RadCheck(
            username="user_test",
            attribute="Cleartext-Password",
            op=":=",
            value="different_secret",
        )
        db_session.add(rc2)
        with pytest.raises(IntegrityError):
            await db_session.commit()
        await db_session.rollback()

    @pytest.mark.asyncio
    async def test_radreply_create_and_unique_constraint(
        self,
        db_session: AsyncSession,
    ) -> None:
        """Test: RadReply creation and uniqueness."""
        rr1 = RadReply(
            username="user_test",
            attribute="Mikrotik-Rate-Limit",
            op="=",
            value="10M/10M",
        )
        db_session.add(rr1)
        await db_session.commit()
        await db_session.refresh(rr1)

        assert rr1.id is not None
        assert rr1.value == "10M/10M"

        # Duplicate should fail
        rr2 = RadReply(
            username="user_test",
            attribute="Mikrotik-Rate-Limit",
            op="=",
            value="20M/20M",
        )
        db_session.add(rr2)
        with pytest.raises(IntegrityError):
            await db_session.commit()
        await db_session.rollback()


class TestNasModel:
    """Test suite for Network Access Server models."""

    @pytest.mark.asyncio
    async def test_nas_create_success(self, db_session: AsyncSession) -> None:
        """Test: Successfully register a NAS with valid IP."""
        nas = Nas(
            nasname="192.168.10.1",
            shortname="CoreRouter",
            type_=NasType.MIKROTIK,
            secret="testing_secret",
            description="Main Router",
        )
        db_session.add(nas)
        await db_session.commit()
        await db_session.refresh(nas)

        assert nas.id is not None
        assert nas.nasname == "192.168.10.1"
        assert nas.type_ == NasType.MIKROTIK
        assert nas.secret == "testing_secret"

    def test_nasname_validator_valid_ip(self) -> None:
        """Test: nasname validator allows valid IP addresses."""
        nas = Nas(nasname="10.0.0.254", secret="test")
        assert nas.nasname == "10.0.0.254"

    def test_nasname_validator_valid_hostname(self) -> None:
        """Test: nasname validator allows valid hostnames."""
        nas = Nas(nasname="router-01.local", secret="test")
        assert nas.nasname == "router-01.local"

    def test_nasname_validator_invalid_format(self) -> None:
        """Test: nasname validator rejects invalid strings."""
        with pytest.raises(ValidationError) as exc:
            Nas.model_validate({"nasname": "invalid ip space", "secret": "test"})
        assert "nasname must be a valid IP address or hostname" in str(exc.value)

        with pytest.raises(ValidationError):
            Nas.model_validate({"nasname": "http://url.format", "secret": "test"})

        with pytest.raises(ValidationError):
            Nas.model_validate({"nasname": "weird@hostname!", "secret": "test"})


class TestRadCheckSecurityHelpers:
    """Test suite for RadCheck security classification helpers."""

    def test_is_sensitive_attribute_for_password(self) -> None:
        """Cleartext-Password is a sensitive attribute."""
        rc = RadCheck(
            username="user",
            attribute="Cleartext-Password",
            op=":=",
            value="secret",
        )
        assert rc.is_sensitive_attribute() is True

    def test_is_sensitive_attribute_for_non_sensitive(self) -> None:
        """Mikrotik-Rate-Limit is NOT sensitive."""
        rc = RadCheck(
            username="user",
            attribute="Mikrotik-Rate-Limit",
            op=":=",
            value="10M/10M",
        )
        assert rc.is_sensitive_attribute() is False

    def test_get_sensitivity_level_returns_string(self) -> None:
        """get_sensitivity_level returns a non-empty string classification."""
        rc = RadCheck(
            username="user",
            attribute="Cleartext-Password",
            op=":=",
            value="secret",
        )
        level = rc.get_sensitivity_level()
        assert isinstance(level, str)
        assert len(level) > 0

    def test_get_required_permission_returns_string(self) -> None:
        """get_required_permission returns a permission string."""
        rc = RadCheck(
            username="user",
            attribute="Cleartext-Password",
            op=":=",
            value="secret",
        )
        perm = rc.get_required_permission()
        assert isinstance(perm, str)
        assert ":" in perm  # All perms follow 'domain:action' format

    def test_can_be_viewed_by_with_permission(self) -> None:
        """can_be_viewed_by returns True when user has required permission."""
        rc = RadCheck(
            username="user",
            attribute="Mikrotik-Rate-Limit",
            op=":=",
            value="10M/10M",
        )
        required = rc.get_required_permission()
        assert rc.can_be_viewed_by([required]) is True

    def test_can_be_viewed_by_without_permission(self) -> None:
        """can_be_viewed_by returns False when user lacks required permission."""
        rc = RadCheck(
            username="user",
            attribute="Cleartext-Password",
            op=":=",
            value="secret",
        )
        assert rc.can_be_viewed_by(["radius:read"]) is False

    def test_get_masked_value_sensitive(self) -> None:
        """Sensitive attributes should return masked value."""
        rc = RadCheck(
            username="user",
            attribute="Cleartext-Password",
            op=":=",
            value="my_real_password",
        )
        masked = rc.get_masked_value()
        assert "my_real_password" not in masked

    def test_get_masked_value_non_sensitive(self) -> None:
        """Non-sensitive attributes should return original value."""
        rc = RadCheck(
            username="user",
            attribute="Mikrotik-Rate-Limit",
            op=":=",
            value="10M/10M",
        )
        masked = rc.get_masked_value()
        assert masked == "10M/10M"
