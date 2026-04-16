"""
Device Access Control Service - IP/MAC Blacklist Management.

[SECURITY] OWASP ASVS V2.8 - Zero Trust Access Control
[AUDIT] All changes logged.
"""


import ipaddress
import re
from datetime import UTC, datetime
from typing import TYPE_CHECKING

from pydantic import BaseModel, Field, field_validator
from sqlmodel import select
from structlog import get_logger

from app.domains.observability.models.audit_model import IPAccessControl
from app.domains.topology.models.device_access_model import MACAccessControl

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.device_access")


# ==============================================================================
# SCHEMAS
# ==============================================================================


class IPRuleCreate(BaseModel):
    """Create IP access rule."""

    ip_address: str = Field(..., description="IP or CIDR (e.g., 203.0.113.0/24)")
    rule_type: str = Field(..., pattern="^(whitelist|blacklist)$")
    description: str | None = None
    applies_to_role: str | None = None

    @field_validator("ip_address")
    @classmethod
    def validate_ip(cls, v: str) -> str:
        """Validate IP or CIDR format."""
        try:
            if "/" in v:
                ipaddress.ip_network(v, strict=False)
            else:
                ipaddress.ip_address(v)
            return v
        except ValueError as e:
            msg = f"Invalid IP format: {e}"
            raise ValueError(msg) from e


class IPRuleRead(BaseModel):
    """IP rule response."""

    id: int
    ip_address: str
    rule_type: str
    description: str | None
    applies_to_role: str | None
    is_active: bool
    created_at: datetime
    created_by: str | None


class MACRuleCreate(BaseModel):
    """Create MAC access rule."""

    mac_address: str = Field(..., description="MAC address (e.g., AA:BB:CC:DD:EE:FF)")
    rule_type: str = Field(..., pattern="^(whitelist|blacklist)$")
    reason: str | None = None
    username: str | None = None
    description: str | None = None
    expires_at: datetime | None = None

    @field_validator("mac_address")
    @classmethod
    def validate_mac(cls, v: str) -> str:
        """Validate and normalize MAC address."""
        # Normalize: remove separators and uppercase
        mac = re.sub(r"[^a-fA-F0-9]", "", v).upper()
        if len(mac) != 12:
            msg = "MAC address must be 12 hex characters"
            raise ValueError(msg)

        # Format as AA:BB:CC:DD:EE:FF
        return ":".join(mac[i : i + 2] for i in range(0, 12, 2))


class MACRuleRead(BaseModel):
    """MAC rule response."""

    id: int
    mac_address: str
    vendor: str = "Unknown"  # [ENRICHMENT] MAC vendor from OUI database
    device_type: str = "Unknown"  # [ENRICHMENT] Inferred device type
    rule_type: str
    reason: str | None
    username: str | None
    description: str | None
    is_active: bool
    expires_at: datetime | None
    created_at: datetime
    created_by: str | None


class BlacklistStats(BaseModel):
    """Blacklist statistics."""

    total_ip_rules: int
    active_ip_blacklist: int
    active_ip_whitelist: int
    total_mac_rules: int
    active_mac_blacklist: int
    active_mac_whitelist: int


# ==============================================================================
# SERVICE
# ==============================================================================


class DeviceAccessService:
    """
    [ZERO TRUST] Device access control service.

    Features:
    - IP blacklist/whitelist management
    - MAC blacklist/whitelist management
    - Rule validation and enforcement
    """

    # -------------------------------------------------------------------------
    # IP RULES
    # -------------------------------------------------------------------------

    async def list_ip_rules(
        self,
        session: AsyncSession,
        *,
        rule_type: str | None = None,
        is_active: bool | None = None,
        limit: int = 100,
    ) -> list[IPAccessControl]:
        """List IP access rules with optional filters."""
        stmt = select(IPAccessControl).limit(limit)

        if rule_type:
            stmt = stmt.where(IPAccessControl.rule_type == rule_type)
        if is_active is not None:
            stmt = stmt.where(IPAccessControl.is_active == is_active)

        stmt = stmt.order_by(IPAccessControl.created_at.desc())
        result = await session.execute(stmt)
        return list(result.scalars().all())

    async def create_ip_rule(
        self,
        session: AsyncSession,
        *,
        rule_in: IPRuleCreate,
        created_by: str,
    ) -> IPAccessControl:
        """Create new IP access rule."""
        logger.info(
            "device_access.ip_rule.create",
            ip=rule_in.ip_address,
            type=rule_in.rule_type,
            by=created_by,
        )

        rule = IPAccessControl(
            ip_address=rule_in.ip_address,
            rule_type=rule_in.rule_type,
            description=rule_in.description,
            applies_to_role=rule_in.applies_to_role,
            is_active=True,
            created_by=created_by,
        )

        session.add(rule)
        await session.commit()
        await session.refresh(rule)

        return rule

    async def delete_ip_rule(
        self,
        session: AsyncSession,
        *,
        rule_id: int,
    ) -> bool:
        """Delete IP access rule."""
        stmt = select(IPAccessControl).where(IPAccessControl.id == rule_id)
        result = await session.execute(stmt)
        rule = result.scalars().first()

        if not rule:
            return False

        await session.delete(rule)
        await session.commit()

        logger.info("device_access.ip_rule.delete", id=rule_id)
        return True

    async def toggle_ip_rule(
        self,
        session: AsyncSession,
        *,
        rule_id: int,
        is_active: bool,
    ) -> IPAccessControl | None:
        """Enable/disable IP rule."""
        stmt = select(IPAccessControl).where(IPAccessControl.id == rule_id)
        result = await session.execute(stmt)
        rule = result.scalars().first()

        if not rule:
            return None

        rule.is_active = is_active
        await session.commit()
        await session.refresh(rule)

        logger.info("device_access.ip_rule.toggle", id=rule_id, active=is_active)
        return rule

    # -------------------------------------------------------------------------
    # MAC RULES
    # -------------------------------------------------------------------------

    async def list_mac_rules(
        self,
        session: AsyncSession,
        *,
        rule_type: str | None = None,
        is_active: bool | None = None,
        limit: int = 100,
    ) -> list[MACAccessControl]:
        """List MAC access rules with optional filters."""
        stmt = select(MACAccessControl).limit(limit)

        if rule_type:
            stmt = stmt.where(MACAccessControl.rule_type == rule_type)
        if is_active is not None:
            stmt = stmt.where(MACAccessControl.is_active == is_active)

        stmt = stmt.order_by(MACAccessControl.created_at.desc())
        result = await session.execute(stmt)
        return list(result.scalars().all())

    async def create_mac_rule(
        self,
        session: AsyncSession,
        *,
        rule_in: MACRuleCreate,
        created_by: str,
    ) -> MACAccessControl:
        """Create new MAC access rule."""
        logger.info(
            "device_access.mac_rule.create",
            mac=rule_in.mac_address,
            type=rule_in.rule_type,
            by=created_by,
        )

        rule = MACAccessControl(
            mac_address=rule_in.mac_address,
            rule_type=rule_in.rule_type,
            reason=rule_in.reason,
            username=rule_in.username,
            description=rule_in.description,
            expires_at=rule_in.expires_at,
            is_active=True,
            created_by=created_by,
        )

        session.add(rule)
        await session.commit()
        await session.refresh(rule)

        return rule

    async def delete_mac_rule(
        self,
        session: AsyncSession,
        *,
        rule_id: int,
    ) -> bool:
        """Delete MAC access rule."""
        stmt = select(MACAccessControl).where(MACAccessControl.id == rule_id)
        result = await session.execute(stmt)
        rule = result.scalars().first()

        if not rule:
            return False

        await session.delete(rule)
        await session.commit()

        logger.info("device_access.mac_rule.delete", id=rule_id)
        return True

    async def check_mac_allowed(
        self,
        session: AsyncSession,
        mac_address: str,
    ) -> tuple[bool, str | None]:
        """
        Check if MAC address is allowed.

        Returns:
            Tuple of (is_allowed, reason)
        """
        # Normalize MAC
        mac = re.sub(r"[^a-fA-F0-9]", "", mac_address).upper()
        mac_formatted = ":".join(mac[i : i + 2] for i in range(0, 12, 2))

        # Check blacklist first
        stmt = select(MACAccessControl).where(
            MACAccessControl.mac_address == mac_formatted,
            MACAccessControl.rule_type == "blacklist",
            MACAccessControl.is_active,
        )
        result = await session.execute(stmt)
        blacklist_rule = result.scalars().first()

        if blacklist_rule:
            # Check expiry
            if blacklist_rule.expires_at and blacklist_rule.expires_at < datetime.now(
                UTC,
            ):
                # Expired, auto-deactivate
                blacklist_rule.is_active = False
                await session.commit()
            else:
                return False, blacklist_rule.reason

        return True, None

    async def get_stats(self, session: AsyncSession) -> BlacklistStats:
        """Get blacklist statistics."""
        # IP stats
        ip_stmt = select(IPAccessControl)
        ip_result = await session.execute(ip_stmt)
        ip_rules = ip_result.scalars().all()

        # MAC stats
        mac_stmt = select(MACAccessControl)
        mac_result = await session.execute(mac_stmt)
        mac_rules = mac_result.scalars().all()

        return BlacklistStats(
            total_ip_rules=len(ip_rules),
            active_ip_blacklist=sum(
                1 for r in ip_rules if r.is_active and r.rule_type == "blacklist"
            ),
            active_ip_whitelist=sum(
                1 for r in ip_rules if r.is_active and r.rule_type == "whitelist"
            ),
            total_mac_rules=len(mac_rules),
            active_mac_blacklist=sum(
                1 for r in mac_rules if r.is_active and r.rule_type == "blacklist"
            ),
            active_mac_whitelist=sum(
                1 for r in mac_rules if r.is_active and r.rule_type == "whitelist"
            ),
        )


# Singleton
device_access_service = DeviceAccessService()
