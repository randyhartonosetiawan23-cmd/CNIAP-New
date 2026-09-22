# ============================================================
# CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE      : Add paginated device listing and atomic device status updates.
# REASON      : Session device controls lacked a backend collection/update contract;
#               removal committed the model before FreeRADIUS cleanup completed.
# RISK        : Partial mutations can leave database authorization state inconsistent.
# MITIGATION  : Apply device and radcheck/radusergroup changes in one transaction,
#               preserve soft blocking, and cover the route through regression tests.
# TESTING     : Hotspot service/router tests are required before merge.
# APPROVAL    : Pending repository review.
# REF         : RADIUS-SESSION-DEVICE-CONTRACT-2026-09-19
# ============================================================

"""Hotspot Service - CNIAP Enterprise v0.9
Purpose: OAuth identity management, device registration, auth event logging

OWASP ASVS Compliance:
- V2.7: OAuth provider verification
- V2.10: Secure credential storage
- V8.2: Data classification (PII)

GDPR Compliance:
- Consent tracking for profile data storage
- Right to erasure support
- Data anonymization
"""

import hashlib
import re
from datetime import UTC, datetime, timedelta
from typing import TYPE_CHECKING, Any

from sqlalchemy import func, or_
from sqlmodel import select
from structlog import get_logger

from app.domains.hotspot.models import (
    AccessDevice,
    AuthEvent,
    AuthEventType,
    DeviceStatus,
    OAuthProvider,
    UserOAuthIdentity,
)
from app.domains.radius.models import (
    RadCheck,
    RadUserGroup,
)

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.hotspot")


def utcnow() -> datetime:
    """Helper: timezone-aware UTC timestamp."""
    return datetime.now(UTC)


def normalize_mac(mac: str) -> str:
    """Normalize MAC address to XX:XX:XX:XX:XX:XX format."""
    clean = re.sub(r"[^a-fA-F0-9]", "", mac).upper()
    if len(clean) != 12:
        msg = f"Invalid MAC address: {mac}"
        raise ValueError(msg)
    return ":".join(clean[i : i + 2] for i in range(0, 12, 2))


class HotspotService:
    """Service untuk Hotspot Platform.

    Provides:
    - OAuth identity management (link/unlink, CRUD)
    - Device registration with MAC validation
    - Auth event logging for user-facing audit trail
    - Device limit enforcement
    """

    # Default device limit per user
    DEFAULT_DEVICE_LIMIT = 3

    # ==========================================================================
    # OAUTH IDENTITY MANAGEMENT
    # ==========================================================================

    async def get_identity_by_provider(
        self,
        session: AsyncSession,
        provider: OAuthProvider,
        provider_user_id: str,
    ) -> UserOAuthIdentity | None:
        """Get OAuth identity by provider and provider user ID."""
        stmt = select(UserOAuthIdentity).where(
            UserOAuthIdentity.provider == provider,
            UserOAuthIdentity.provider_user_id == provider_user_id,
        )
        result = await session.execute(stmt)
        return result.scalar_one_or_none()

    async def get_identity_by_email(
        self,
        session: AsyncSession,
        email: str,
    ) -> UserOAuthIdentity | None:
        """Get OAuth identity by email."""
        stmt = select(UserOAuthIdentity).where(
            UserOAuthIdentity.email == email.lower(),
            UserOAuthIdentity.is_active,
        )
        result = await session.execute(stmt)
        return result.scalar_one_or_none()

    async def get_identity_by_username(
        self,
        session: AsyncSession,
        username: str,
    ) -> UserOAuthIdentity | None:
        """Get OAuth identity by internal username."""
        stmt = select(UserOAuthIdentity).where(
            UserOAuthIdentity.username == username,
        )
        result = await session.execute(stmt)
        return result.scalar_one_or_none()

    async def create_identity(
        self,
        session: AsyncSession,
        *,
        provider: OAuthProvider,
        provider_user_id: str,
        email: str,
        email_verified: bool = False,
        profile_data: dict[str, Any] | None = None,
        consent_given: bool = True,
        access_token: str | None = None,
        refresh_token: str | None = None,
        token_expires_at: datetime | None = None,
        login_ip: str | None = None,
    ) -> UserOAuthIdentity:
        """Create a new OAuth identity.

        Username is auto-generated from provider and email domain.
        """
        # Generate internal username
        email_lower = email.lower()
        domain = email_lower.split("@")[1] if "@" in email_lower else "unknown"
        username = f"oauth_{provider.value}_{provider_user_id[:8]}@{domain}"

        # Hash access token for validation (don't store plaintext)
        access_token_hash = None
        if access_token:
            access_token_hash = hashlib.sha256(access_token.encode()).hexdigest()[:32]

        identity = UserOAuthIdentity(
            username=username,
            provider=provider,
            provider_user_id=provider_user_id,
            email=email_lower,
            email_verified=email_verified,
            profile_data=profile_data or {},
            consent_given=consent_given,
            consent_given_at=utcnow() if consent_given else None,
            is_active=True,
            access_token_hash=access_token_hash,
            refresh_token_encrypted=refresh_token,  # Should be encrypted in production
            token_expires_at=token_expires_at,
            last_login_at=utcnow(),
            last_login_ip=login_ip,
            created_at=utcnow(),
        )

        session.add(identity)
        await session.commit()
        await session.refresh(identity)

        logger.info(
            "hotspot.identity_created",
            provider=provider.value,
            email=email_lower,
            username=username,
        )

        return identity

    async def update_login_info(
        self,
        session: AsyncSession,
        identity_id: int,
        *,
        login_ip: str | None = None,
        access_token: str | None = None,
        token_expires_at: datetime | None = None,
    ) -> UserOAuthIdentity | None:
        """Update last login info for an identity."""
        identity = await session.get(UserOAuthIdentity, identity_id)
        if not identity:
            return None

        identity.last_login_at = utcnow()
        if login_ip:
            identity.last_login_ip = login_ip
        if access_token:
            identity.access_token_hash = hashlib.sha256(
                access_token.encode(),
            ).hexdigest()[:32]
        if token_expires_at:
            identity.token_expires_at = token_expires_at

        session.add(identity)
        await session.commit()
        await session.refresh(identity)

        return identity

    async def deactivate_identity(
        self,
        session: AsyncSession,
        identity_id: int,
    ) -> bool:
        """Deactivate an OAuth identity (soft delete)."""
        identity = await session.get(UserOAuthIdentity, identity_id)
        if not identity:
            return False

        identity.is_active = False
        session.add(identity)
        await session.commit()

        logger.info("hotspot.identity_deactivated", identity_id=identity_id)
        return True

    # ==========================================================================
    # DEVICE MANAGEMENT
    # ==========================================================================

    async def register_device(
        self,
        session: AsyncSession,
        *,
        oauth_identity_id: int,
        mac_address: str,
        device_name: str | None = None,
        device_type: str | None = None,
        registered_from_ip: str | None = None,
        auto_login_days: int = 30,
        device_limit: int | None = None,
    ) -> AccessDevice:
        """Register a new device for an OAuth identity.

        Args:
            oauth_identity_id: Owner's OAuth identity ID
            mac_address: Device MAC (will be normalized)
            device_name: User-friendly name
            device_type: smartphone, laptop, tablet, etc.
            registered_from_ip: IP from which device was registered
            auto_login_days: How long device can auto-login (MAC caching)
            device_limit: Max devices per user (default: 3)

        Returns:
            Created AccessDevice

        Raises:
            ValueError: If device limit exceeded or invalid MAC

        """
        limit = device_limit or self.DEFAULT_DEVICE_LIMIT

        # Check device limit
        device_count = await self.get_device_count(session, oauth_identity_id)
        if device_count >= limit:
            msg = f"Device limit reached ({limit}). Remove a device before adding new ones."
            raise ValueError(
                msg,
            )

        # Normalize MAC
        try:
            normalized_mac = normalize_mac(mac_address)
        except ValueError as e:
            raise ValueError(str(e)) from e

        # Check if MAC already registered
        existing = await self.get_device_by_mac(session, normalized_mac)
        if existing:
            if existing.oauth_identity_id == oauth_identity_id:
                # Same user, update device
                # Same user, update device
                existing.status = DeviceStatus.ACTIVE
                existing.device_name = device_name or existing.device_name
                existing.device_type = device_type or existing.device_type
                existing.cache_expires_at = utcnow() + timedelta(days=auto_login_days)
                session.add(existing)
                await session.commit()
                await session.refresh(existing)

                # Sync to RADIUS
                identity = await session.get(UserOAuthIdentity, oauth_identity_id)
                await self._sync_device_to_radius(session, existing, identity)
                await session.commit()

                return existing
            msg = f"MAC address {normalized_mac} is already registered to another user"
            raise ValueError(
                msg,
            )

        device = AccessDevice(
            oauth_identity_id=oauth_identity_id,
            mac_address=normalized_mac,
            device_name=device_name,
            device_type=device_type,
            status=DeviceStatus.ACTIVE,
            is_auto_login_enabled=True,
            cache_expires_at=utcnow() + timedelta(days=auto_login_days),
            registered_from_ip=registered_from_ip,
            created_at=utcnow(),
        )

        session.add(device)
        await session.commit()
        await session.refresh(device)

        # Sync to RADIUS
        identity = await session.get(UserOAuthIdentity, oauth_identity_id)
        await self._sync_device_to_radius(session, device, identity)
        await session.commit()

        logger.info(
            "hotspot.device_registered",
            device_id=device.id,
            mac=normalized_mac,
            owner_id=oauth_identity_id,
        )

        return device

    async def get_device_by_mac(
        self,
        session: AsyncSession,
        mac_address: str,
    ) -> AccessDevice | None:
        """Get device by MAC address."""
        try:
            normalized = normalize_mac(mac_address)
        except ValueError:
            return None

        stmt = select(AccessDevice).where(AccessDevice.mac_address == normalized)
        result = await session.execute(stmt)
        return result.scalar_one_or_none()

    async def get_user_devices(
        self,
        session: AsyncSession,
        oauth_identity_id: int,
        *,
        include_inactive: bool = False,
    ) -> list[AccessDevice]:
        """Get all devices for an OAuth identity."""
        stmt = select(AccessDevice).where(
            AccessDevice.oauth_identity_id == oauth_identity_id,
        )

        if not include_inactive:
            stmt = stmt.where(AccessDevice.status == DeviceStatus.ACTIVE)

        stmt = stmt.order_by(AccessDevice.created_at.desc())

        result = await session.execute(stmt)
        return list(result.scalars().all())

    async def list_devices(
        self,
        session: AsyncSession,
        *,
        query: str | None = None,
        identity_id: int | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> dict[str, Any]:
        """Return the enriched, paginated device registry projection."""
        from app.domains.radius.models.radius_models import RadiusUserMetadata

        filters = []
        normalized_query = query.strip() if query else None
        if normalized_query:
            pattern = f"%{normalized_query}%"
            filters.append(
                or_(
                    AccessDevice.mac_address.ilike(pattern),
                    AccessDevice.device_name.ilike(pattern),
                    UserOAuthIdentity.username.ilike(pattern),
                ),
            )
        if identity_id is not None:
            filters.append(AccessDevice.oauth_identity_id == identity_id)

        count_stmt = (
            select(func.count(AccessDevice.id))
            .join(
                UserOAuthIdentity,
                AccessDevice.oauth_identity_id == UserOAuthIdentity.id,
            )
            .where(*filters)
        )
        total_result = await session.execute(count_stmt)
        total = int(total_result.scalar() or 0)

        stmt = (
            select(AccessDevice, UserOAuthIdentity, RadiusUserMetadata)
            .join(
                UserOAuthIdentity,
                AccessDevice.oauth_identity_id == UserOAuthIdentity.id,
            )
            .outerjoin(
                RadiusUserMetadata,
                UserOAuthIdentity.username == RadiusUserMetadata.username,
            )
            .where(*filters)
            .order_by(AccessDevice.created_at.desc())
            .offset(offset)
            .limit(limit)
        )
        result = await session.execute(stmt)

        items: list[dict[str, Any]] = []
        for device, identity, metadata in result.all():
            intelligence = await self._classify_device(
                session,
                device.mac_address,
            )
            status_value = device.status.value if device.status else DeviceStatus.ACTIVE.value
            items.append(
                {
                    "id": device.id,
                    "mac_address": device.mac_address,
                    "device_name": device.device_name,
                    "hostname": intelligence["hostname"],
                    "vendor": intelligence["vendor"],
                    "os": intelligence["os"],
                    "device_type": intelligence["device_type"],
                    "is_randomized": intelligence["is_randomized"],
                    "icon": intelligence["icon"],
                    "status": status_value,
                    "identity_id": device.oauth_identity_id,
                    "identity_username": identity.username,
                    "identity_name": metadata.full_name if metadata else None,
                    "is_whitelisted": status_value == DeviceStatus.ACTIVE.value,
                    "is_blocked": status_value == DeviceStatus.BLOCKED.value,
                    "is_auto_login_enabled": device.is_auto_login_enabled,
                    "first_seen": device.created_at.isoformat() if device.created_at else None,
                    "last_seen": device.last_seen_at.isoformat() if device.last_seen_at else None,
                    "last_nas_ip": device.last_ip_address,
                },
            )

        return {"items": items, "total": total}

    async def _classify_device(
        self,
        session: AsyncSession,
        mac_address: str,
    ) -> dict[str, Any]:
        """Keep device intelligence behind one testable service seam."""
        from app.domains.radius.services.device_intelligence_service import (
            device_intelligence_service,
        )

        return await device_intelligence_service.classify_device(
            mac_address,
            db_session=session,
        )

    async def get_device_count(
        self,
        session: AsyncSession,
        oauth_identity_id: int,
    ) -> int:
        """Count active devices for an OAuth identity."""
        stmt = (
            select(func.count(AccessDevice.id))
            .where(AccessDevice.oauth_identity_id == oauth_identity_id)
            .where(AccessDevice.status == DeviceStatus.ACTIVE)
        )
        result = await session.execute(stmt)
        return result.scalar() or 0

    async def _sync_device_to_radius(
        self,
        session: AsyncSession,
        device: AccessDevice,
        identity: UserOAuthIdentity | None = None,
    ) -> None:
        """Sync a registered device to FreeRADIUS tables for MAC auth."""
        # 1. Add/Update RadCheck (Attribute: Cleartext-Password, Value: MAC)
        stmt = select(RadCheck).where(
            RadCheck.username == device.mac_address,
            RadCheck.attribute == "Cleartext-Password",
        )
        res = await session.execute(stmt)
        db_check = res.scalar_one_or_none()

        comment = f"MAB for {identity.username}" if identity else f"MAB for device {device.id}"
        if not db_check:
            db_check = RadCheck(
                username=device.mac_address,
                attribute="Cleartext-Password",
                op=":=",
                value=device.mac_address,
                comment=comment,
            )
            session.add(db_check)
        else:
            db_check.comment = comment
            session.add(db_check)

        # 2. Add/Update RadUserGroup
        domain = "unknown"
        if identity and "@" in identity.email:
            domain = identity.email.split("@")[1]
        # Mapping policy (Hardcoded for Politala 2026 standards)
        group_name = "Mahasiswa"
        if domain == "politala.ac.id":
            # For now, everything goes to Mahasiswa as it's the only profile with QoS
            group_name = "Mahasiswa"

        stmt_group = select(RadUserGroup).where(
            RadUserGroup.username == device.mac_address,
        )
        res_group = await session.execute(stmt_group)
        db_usergroup = res_group.scalar_one_or_none()

        if not db_usergroup:
            db_usergroup = RadUserGroup(
                username=device.mac_address,
                groupname=group_name,
                priority=1,
            )
            session.add(db_usergroup)
        else:
            db_usergroup.groupname = group_name
            session.add(db_usergroup)

    async def _cleanup_radius_device(
        self,
        session: AsyncSession,
        mac_address: str,
    ) -> None:
        """Delete RADIUS entries for a device."""
        from sqlalchemy import delete
        await session.execute(
            delete(RadCheck).where(RadCheck.username == mac_address),
        )
        await session.execute(
            delete(RadUserGroup).where(RadUserGroup.username == mac_address),
        )

    async def remove_device(
        self,
        session: AsyncSession,
        device_id: int,
        oauth_identity_id: int | None = None,
    ) -> bool:
        """Remove a device (soft delete by setting status to BLOCKED).

        Args:
            device_id: Device to remove
            oauth_identity_id: If provided, verify ownership

        Returns:
            True if device was removed

        """
        device = await session.get(AccessDevice, device_id)
        if not device:
            return False

        if oauth_identity_id and device.oauth_identity_id != oauth_identity_id:
            msg = "Device does not belong to this user"
            raise ValueError(msg)

        device.status = DeviceStatus.BLOCKED
        device.is_auto_login_enabled = False
        session.add(device)

        # Keep the device projection and RADIUS authorization rows atomic.
        await self._cleanup_radius_device(session, device.mac_address)
        await session.commit()

        logger.info("hotspot.device_removed", device_id=device_id)
        return True

    async def update_device(
        self,
        session: AsyncSession,
        device_id: int,
        *,
        device_name: str | None = None,
        device_type: str | None = None,
        status: DeviceStatus | None = None,
        is_auto_login_enabled: bool | None = None,
        is_blocked: bool | None = None,
    ) -> AccessDevice | None:
        """Update device metadata and synchronize its RADIUS authorization."""
        device = await session.get(AccessDevice, device_id)
        if not device:
            return None

        if device_name is not None:
            device.device_name = device_name
        if device_type is not None:
            device.device_type = device_type
        if status is not None:
            device.status = status
        if is_blocked is not None:
            device.status = DeviceStatus.BLOCKED if is_blocked else DeviceStatus.ACTIVE
            if is_auto_login_enabled is None:
                is_auto_login_enabled = not is_blocked
        if is_auto_login_enabled is not None:
            device.is_auto_login_enabled = is_auto_login_enabled
        if device.status == DeviceStatus.BLOCKED:
            device.is_auto_login_enabled = False

        session.add(device)
        if device.status == DeviceStatus.BLOCKED or not device.is_auto_login_enabled:
            await self._cleanup_radius_device(session, device.mac_address)
        else:
            identity = await session.get(UserOAuthIdentity, device.oauth_identity_id)
            await self._sync_device_to_radius(session, device, identity)

        await session.commit()
        await session.refresh(device)
        logger.info(
            "hotspot.device_updated",
            device_id=device_id,
            status=device.status.value if device.status else None,
            auto_login=device.is_auto_login_enabled,
        )
        return device

    async def update_device_activity(
        self,
        session: AsyncSession,
        mac_address: str,
        *,
        last_seen_ap: str | None = None,
        last_ip_address: str | None = None,
        user_agent: str | None = None,
    ) -> AccessDevice | None:
        """Update device last seen info (called from accounting)."""
        device = await self.get_device_by_mac(session, mac_address)
        if not device:
            return None

        device.last_seen_at = utcnow()
        if last_seen_ap:
            device.last_seen_ap = last_seen_ap
        if last_ip_address:
            device.last_ip_address = last_ip_address
        if user_agent:
            device.user_agent = user_agent

        session.add(device)
        await session.commit()
        await session.refresh(device)

        return device

    # ==========================================================================
    # AUTH EVENT LOGGING
    # ==========================================================================

    async def log_auth_event(
        self,
        session: AsyncSession,
        *,
        username: str,
        event_type: AuthEventType,
        event_result: str = "success",
        event_message: str | None = None,
        mac_address: str | None = None,
        ip_address: str | None = None,
        user_agent: str | None = None,
        nas_identifier: str | None = None,
        oauth_provider: OAuthProvider | None = None,
        extra_data: dict[str, Any] | None = None,
    ) -> AuthEvent:
        """Log an authentication event for user-facing audit.
        """
        # Normalize MAC if provided
        normalized_mac = None
        if mac_address:
            try:
                normalized_mac = normalize_mac(mac_address)
            except ValueError:
                normalized_mac = mac_address  # Keep as-is if invalid

        event = AuthEvent(
            username=username,
            event_type=event_type,
            event_result=event_result,
            event_message=event_message,
            mac_address=normalized_mac,
            ip_address=ip_address,
            user_agent=user_agent,
            nas_identifier=nas_identifier,
            oauth_provider=oauth_provider,
            extra_data=extra_data or {},
            created_at=utcnow(),
            is_anonymized=False,
        )

        session.add(event)
        await session.commit()
        await session.refresh(event)

        logger.debug(
            "hotspot.auth_event_logged",
            event_id=event.id,
            type=event_type.value,
            user=username,
            result=event_result,
        )

        return event

    async def get_user_auth_history(
        self,
        session: AsyncSession,
        username: str,
        *,
        limit: int = 50,
        offset: int = 0,
        event_types: list[AuthEventType] | None = None,
    ) -> list[AuthEvent]:
        """Get authentication history for a user (self-service portal)."""
        stmt = (
            select(AuthEvent)
            .where(AuthEvent.username == username)
            .order_by(AuthEvent.created_at.desc())
        )

        if event_types:
            stmt = stmt.where(AuthEvent.event_type.in_(event_types))

        stmt = stmt.offset(offset).limit(limit)

        result = await session.execute(stmt)
        return list(result.scalars().all())

    # ==========================================================================
    # GDPR COMPLIANCE
    # ==========================================================================

    async def delete_user_data(
        self,
        session: AsyncSession,
        oauth_identity_id: int,
    ) -> dict[str, int]:
        """Delete all user data (GDPR Right to Erasure).

        Returns:
            Dict with counts of deleted records

        """
        # Get identity
        identity = await session.get(UserOAuthIdentity, oauth_identity_id)
        if not identity:
            return {"error": "Identity not found"}

        username = identity.username

        # Delete devices
        device_stmt = select(AccessDevice).where(
            AccessDevice.oauth_identity_id == oauth_identity_id,
        )
        devices = await session.execute(device_stmt)
        device_count = 0
        for device in devices.scalars().all():
            await session.delete(device)
            device_count += 1

        # Anonymize auth events (don't delete for security audit)
        event_stmt = select(AuthEvent).where(
            AuthEvent.username == username,
            not AuthEvent.is_anonymized,
        )
        events = await session.execute(event_stmt)
        event_count = 0
        for event in events.scalars().all():
            event.anonymize()
            session.add(event)
            event_count += 1

        # Delete identity
        await session.delete(identity)

        await session.commit()

        logger.info(
            "hotspot.user_data_deleted",
            identity_id=oauth_identity_id,
            devices=device_count,
            events_anonymized=event_count,
        )

        return {
            "identity_deleted": 1,
            "devices_deleted": device_count,
            "events_anonymized": event_count,
        }


# Singleton instance
hotspot_service = HotspotService()
