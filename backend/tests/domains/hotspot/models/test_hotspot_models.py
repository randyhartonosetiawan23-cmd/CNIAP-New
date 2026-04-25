# ==============================================================================
# Tests: Hotspot Domain Models - CNIAP Enterprise v0.9
# ==============================================================================

import uuid
from typing import TYPE_CHECKING

import pytest
import pytest_asyncio
from app.domains.hotspot.models.hotspot_models import (
    AccessDevice,
    DeviceStatus,
    HotspotVoucher,
    OAuthProvider,
    UserOAuthIdentity,
    VoucherStatus,
    VoucherTemplate,
)
from sqlalchemy.exc import IntegrityError

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession


@pytest_asyncio.fixture
async def base_oauth_user(db_session: AsyncSession) -> UserOAuthIdentity:
    """Fixture: Create a standard OAuth user."""
    oauth_user = UserOAuthIdentity(
        username="mhs_test",
        provider=OAuthProvider.GOOGLE,
        provider_user_id="google_sub_123456",
        email="mhs_test@mhs.politala.ac.id",
        email_verified=True,
    )
    db_session.add(oauth_user)
    await db_session.commit()
    await db_session.refresh(oauth_user)
    return oauth_user


class TestAccessDeviceConstraints:
    """Test suite for AccessDevice model."""

    @pytest.mark.asyncio
    async def test_create_device_success(
        self,
        db_session: AsyncSession,
        base_oauth_user: UserOAuthIdentity,
    ) -> None:
        """Test: Successfully register an access device."""
        device = AccessDevice(
            oauth_identity_id=base_oauth_user.id,
            mac_address="00:11:22:33:44:55",
            device_name="Test Phone",
            status=DeviceStatus.ACTIVE,
        )
        db_session.add(device)
        await db_session.commit()
        await db_session.refresh(device)

        assert device.id is not None
        assert device.mac_address == "00:11:22:33:44:55"
        assert device.is_auto_login_enabled is True
        assert device.status == DeviceStatus.ACTIVE

    @pytest.mark.asyncio
    async def test_unique_mac_address(
        self,
        db_session: AsyncSession,
        base_oauth_user: UserOAuthIdentity,
    ) -> None:
        """Test: Enforce unique MAC address constraint."""
        device1 = AccessDevice(
            oauth_identity_id=base_oauth_user.id,
            mac_address="AA:BB:CC:DD:EE:FF",
        )
        device2 = AccessDevice(
            oauth_identity_id=base_oauth_user.id,
            mac_address="AA:BB:CC:DD:EE:FF",  # Duplicate MAC
        )
        db_session.add(device1)
        await db_session.commit()

        db_session.add(device2)
        with pytest.raises(IntegrityError):
            await db_session.commit()
        await db_session.rollback()


class TestVoucherModels:
    """Test suite for VoucherTemplate and HotspotVoucher models."""

    @pytest.mark.asyncio
    async def test_create_template_and_voucher(self, db_session: AsyncSession) -> None:
        """Test: Successfully create a voucher template and associated voucher."""
        template = VoucherTemplate(
            name="1 Hour Free Tier",
            session_timeout_minutes=60,
            max_down_kbps=2048,
            max_up_kbps=1024,
        )
        db_session.add(template)
        await db_session.commit()
        await db_session.refresh(template)

        batch_id = str(uuid.uuid4())
        voucher = HotspotVoucher(
            code="VOUCHER12345",
            status=VoucherStatus.ACTIVE,
            template_id=template.id,
            batch_id=batch_id,
        )
        db_session.add(voucher)
        await db_session.commit()
        await db_session.refresh(voucher)

        assert template.id is not None
        assert voucher.id is not None
        assert voucher.code == "VOUCHER12345"
        assert voucher.status == VoucherStatus.ACTIVE
        assert voucher.template_id == template.id

    @pytest.mark.asyncio
    async def test_unique_voucher_code(self, db_session: AsyncSession) -> None:
        """Test: Enforce unique voucher code."""
        template = VoucherTemplate(name="Duplicate Test Template")
        db_session.add(template)
        await db_session.commit()
        await db_session.refresh(template)

        batch_id = str(uuid.uuid4())
        v1 = HotspotVoucher(code="DUPCODE", template_id=template.id, batch_id=batch_id)
        v2 = HotspotVoucher(code="DUPCODE", template_id=template.id, batch_id=batch_id)

        db_session.add(v1)
        await db_session.commit()

        db_session.add(v2)
        with pytest.raises(IntegrityError):
            await db_session.commit()
        await db_session.rollback()
