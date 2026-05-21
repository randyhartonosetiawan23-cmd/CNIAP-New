"""Seed Data Initialization — CNIAP Enterprise v0.9.

[DESIGN] Idempotent seed runner executed on every startup.
Only inserts records that don't already exist.
Covers: Roles, FeatureFlags, SystemSettings, RADIUS Dictionary,
        InternetPlans, BandwidthProfiles.

Called from app/main.py lifespan after superadmin creation.
"""

from typing import TYPE_CHECKING

import structlog
from sqlmodel import select

from app.db.session import async_session_factory

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = structlog.get_logger(__name__)


# =============================================================================
# 1. ROLES
# =============================================================================


async def seed_roles(session: AsyncSession) -> dict[str, int]:
    """Seed default roles from DEFAULT_ROLES registry. Idempotent."""
    from app.domains.identity.models.role_model import DEFAULT_ROLES, Role

    created = 0
    skipped = 0

    for slug, role_data in DEFAULT_ROLES.items():
        stmt = select(Role).where(Role.slug == slug)
        result = await session.execute(stmt)
        existing = result.scalars().first()

        if existing:
            skipped += 1
            continue

        role = Role(
            slug=role_data["slug"],
            name=role_data["name"],
            description=role_data.get("description", ""),
            permissions=role_data.get("permissions", []),
            is_system=role_data.get("is_system", False),
            priority=role_data.get("priority", 100),
            require_mfa=role_data.get("require_mfa", False),
            max_sessions=role_data.get("max_sessions", 3),
            session_timeout_minutes=role_data.get("session_timeout_minutes", 480),
        )
        session.add(role)
        created += 1
        logger.info("seed.role.created", slug=slug)

    if created:
        await session.flush()

    return {"created": created, "skipped": skipped}


# =============================================================================
# 2. FEATURE FLAGS
# =============================================================================


async def seed_feature_flags(session: AsyncSession) -> dict[str, int]:
    """Seed feature flags from FEATURE_REGISTRY. Idempotent."""
    from app.domains.system.models.feature_flag import FEATURE_REGISTRY, FeatureFlag

    created = 0
    skipped = 0

    for feature_data in FEATURE_REGISTRY:
        stmt = select(FeatureFlag).where(
            FeatureFlag.name == feature_data["name"],
        )
        result = await session.execute(stmt)
        existing = result.scalars().first()

        if existing:
            skipped += 1
            continue

        feature = FeatureFlag(**feature_data)
        # [FIX] Ensure naive datetimes for AsyncPG
        if feature.created_at and feature.created_at.tzinfo:
            feature.created_at = feature.created_at.replace(tzinfo=None)
        if feature.updated_at and feature.updated_at.tzinfo:
            feature.updated_at = feature.updated_at.replace(tzinfo=None)

        session.add(feature)
        created += 1

    if created:
        await session.flush()

    return {"created": created, "skipped": skipped}


# =============================================================================
# 3. SYSTEM SETTINGS
# =============================================================================


async def seed_system_settings(session: AsyncSession) -> dict[str, int]:
    """Seed default system settings. Idempotent."""
    from app.domains.system.models.system_setting import SystemSetting

    DEFAULTS = [
        # SMTP
        {
            "key": "smtp_host",
            "value": "",
            "group": "smtp",
            "type": "string",
            "description": "SMTP Server Host",
        },
        {
            "key": "smtp_port",
            "value": "587",
            "group": "smtp",
            "type": "int",
            "description": "SMTP Port",
        },
        {
            "key": "smtp_user",
            "value": "",
            "group": "smtp",
            "type": "string",
            "description": "SMTP Username",
        },
        {
            "key": "smtp_pass",
            "value": "",
            "group": "smtp",
            "type": "string",
            "is_secret": True,
            "description": "SMTP Password",
        },
        {
            "key": "smtp_secure",
            "value": "true",
            "group": "smtp",
            "type": "bool",
            "description": "Use TLS/SSL",
        },
        # Zabbix
        {
            "key": "zabbix_url",
            "value": "",
            "group": "zabbix",
            "type": "string",
            "description": "Zabbix API URL",
        },
        {
            "key": "zabbix_token",
            "value": "",
            "group": "zabbix",
            "type": "string",
            "is_secret": True,
            "description": "Zabbix API Token",
        },
        # Notification
        {
            "key": "telegram_bot_token",
            "value": "",
            "group": "notification",
            "type": "string",
            "is_secret": True,
            "description": "Telegram Bot Token",
        },
        {
            "key": "telegram_chat_id",
            "value": "",
            "group": "notification",
            "type": "string",
            "description": "Telegram Chat ID",
        },
        # Branding
        {
            "key": "org_name",
            "value": "CNIAP Enterprise",
            "group": "branding",
            "type": "string",
            "description": "Organization Name",
        },
        {
            "key": "org_logo_url",
            "value": "",
            "group": "branding",
            "type": "string",
            "description": "Organization Logo URL",
        },
        # Session
        {
            "key": "session_timeout_minutes",
            "value": "480",
            "group": "security",
            "type": "int",
            "description": "Default session timeout (minutes)",
        },
        {
            "key": "max_login_attempts",
            "value": "5",
            "group": "security",
            "type": "int",
            "description": "Max login attempts before lockout",
        },
        {
            "key": "lockout_duration_minutes",
            "value": "15",
            "group": "security",
            "type": "int",
            "description": "Account lockout duration (minutes)",
        },
        # [2026-05-21] randyhartonosetiawan23@mhs.politala.ac.id
        # CHANGE  : Added portal_allowed_networks seed setting under security group.
        # REASON  : Expose ALLOWED_LOCAL_NETWORKS config via UI so admins can manage
        #           IP whitelisting for sensitive Captive Portal operations without
        #           touching .env or restarting containers.
        # IMPACT  : init_seed_data.py, settings_api.py, portal.py
        # REF     : none
        {
            "key": "portal_allowed_networks",
            "value": "0.0.0.0/0",
            "group": "security",
            "type": "string",
            "description": "Allowed networks for sensitive portal operations (CIDR). Use 0.0.0.0/0 to allow all.",
        },
        # Billing & Renewal
        {
            "key": "auto_renewal_enabled",
            "value": "false",
            "group": "billing",
            "type": "bool",
            "description": "Enable automated voucher renewal",
        },
        {
            "key": "renewal_notification_days",
            "value": "3",
            "group": "billing",
            "type": "int",
            "description": "Days before expiry to send notification",
        },
        {
            "key": "postpaid_grace_period_days",
            "value": "7",
            "group": "billing",
            "type": "int",
            "description": "Grace period for postpaid payments",
        },
        {
            "key": "billing_currency",
            "value": "IDR",
            "group": "billing",
            "type": "string",
            "description": "System default currency",
        },
    ]

    created = 0
    skipped = 0

    for setting_data in DEFAULTS:
        existing = await session.get(SystemSetting, setting_data["key"])
        if existing:
            skipped += 1
            continue

        setting = SystemSetting(**setting_data)
        session.add(setting)
        created += 1

    if created:
        await session.flush()

    return {"created": created, "skipped": skipped}


# =============================================================================
# 4. RADIUS DICTIONARY (RFC 2865/2866 Standard Attributes)
# =============================================================================


async def seed_radius_dictionary(session: AsyncSession) -> dict[str, int]:
    """Seed RFC standard RADIUS dictionary attributes. Idempotent."""
    from app.domains.radius.models.radius_dictionary import (
        RadiusDictionaryAttribute,
        RadiusDictionaryValue,
    )

    # Core RFC 2865/2866 + vendor attributes
    RFC_ATTRIBUTES = [
        # Standard (RFC 2865)
        {
            "name": "User-Name",
            "vendor": "Standard",
            "type": "string",
            "is_common": True,
            "description": "RFC 2865 §5.1 — User identifier",
        },
        {
            "name": "User-Password",
            "vendor": "Standard",
            "type": "string",
            "description": "RFC 2865 §5.2 — User password (PAP)",
        },
        {
            "name": "CHAP-Password",
            "vendor": "Standard",
            "type": "octets",
            "description": "RFC 2865 §5.3 — CHAP response",
        },
        {
            "name": "NAS-IP-Address",
            "vendor": "Standard",
            "type": "ipaddr",
            "is_common": True,
            "description": "RFC 2865 §5.4",
        },
        {
            "name": "NAS-Port",
            "vendor": "Standard",
            "type": "integer",
            "description": "RFC 2865 §5.5",
        },
        {
            "name": "Service-Type",
            "vendor": "Standard",
            "type": "integer",
            "has_values": True,
            "is_common": True,
            "description": "RFC 2865 §5.6",
        },
        {
            "name": "Framed-Protocol",
            "vendor": "Standard",
            "type": "integer",
            "has_values": True,
            "description": "RFC 2865 §5.7",
        },
        {
            "name": "Framed-IP-Address",
            "vendor": "Standard",
            "type": "ipaddr",
            "is_common": True,
            "description": "RFC 2865 §5.8",
        },
        {
            "name": "Framed-IP-Netmask",
            "vendor": "Standard",
            "type": "ipaddr",
            "description": "RFC 2865 §5.9",
        },
        {
            "name": "Filter-Id",
            "vendor": "Standard",
            "type": "string",
            "description": "RFC 2865 §5.11",
        },
        {
            "name": "Reply-Message",
            "vendor": "Standard",
            "type": "string",
            "is_common": True,
            "description": "RFC 2865 §5.18",
        },
        {
            "name": "State",
            "vendor": "Standard",
            "type": "octets",
            "description": "RFC 2865 §5.24",
        },
        {
            "name": "Class",
            "vendor": "Standard",
            "type": "octets",
            "description": "RFC 2865 §5.25",
        },
        {
            "name": "Session-Timeout",
            "vendor": "Standard",
            "type": "integer",
            "is_common": True,
            "description": "RFC 2865 §5.27 — Max session seconds",
        },
        {
            "name": "Idle-Timeout",
            "vendor": "Standard",
            "type": "integer",
            "is_common": True,
            "description": "RFC 2865 §5.28",
        },
        {
            "name": "Called-Station-Id",
            "vendor": "Standard",
            "type": "string",
            "is_common": True,
            "description": "RFC 2865 §5.30 — AP MAC/SSID",
        },
        {
            "name": "Calling-Station-Id",
            "vendor": "Standard",
            "type": "string",
            "is_common": True,
            "description": "RFC 2865 §5.31 — Client MAC",
        },
        {
            "name": "NAS-Identifier",
            "vendor": "Standard",
            "type": "string",
            "is_common": True,
            "description": "RFC 2865 §5.32",
        },
        # RFC 2866 Accounting
        {
            "name": "Acct-Status-Type",
            "vendor": "Standard",
            "type": "integer",
            "has_values": True,
            "is_common": True,
            "description": "RFC 2866 §5.1",
        },
        {
            "name": "Acct-Session-Id",
            "vendor": "Standard",
            "type": "string",
            "is_common": True,
            "description": "RFC 2866 §5.5",
        },
        {
            "name": "Acct-Session-Time",
            "vendor": "Standard",
            "type": "integer",
            "is_common": True,
            "description": "RFC 2866 §5.7",
        },
        {
            "name": "Acct-Input-Octets",
            "vendor": "Standard",
            "type": "integer",
            "is_common": True,
            "description": "RFC 2866 §5.3",
        },
        {
            "name": "Acct-Output-Octets",
            "vendor": "Standard",
            "type": "integer",
            "is_common": True,
            "description": "RFC 2866 §5.4",
        },
        {
            "name": "Acct-Input-Packets",
            "vendor": "Standard",
            "type": "integer",
            "description": "RFC 2866 §5.8",
        },
        {
            "name": "Acct-Output-Packets",
            "vendor": "Standard",
            "type": "integer",
            "description": "RFC 2866 §5.9",
        },
        {
            "name": "Acct-Terminate-Cause",
            "vendor": "Standard",
            "type": "integer",
            "has_values": True,
            "is_common": True,
            "description": "RFC 2866 §5.10",
        },
        # WISPr (Vendor 14122)
        {
            "name": "WISPr-Bandwidth-Max-Up",
            "vendor": "WISPr",
            "type": "integer",
            "is_common": True,
            "description": "WISPr §2.7 — Max upload bps",
        },
        {
            "name": "WISPr-Bandwidth-Max-Down",
            "vendor": "WISPr",
            "type": "integer",
            "is_common": True,
            "description": "WISPr §2.8 — Max download bps",
        },
        # MikroTik (Vendor 14988)
        {
            "name": "Mikrotik-Rate-Limit",
            "vendor": "Mikrotik",
            "type": "string",
            "is_common": True,
            "description": "MikroTik rate limit string (rx/tx)",
        },
        {
            "name": "Mikrotik-Recv-Limit",
            "vendor": "Mikrotik",
            "type": "integer",
            "description": "MikroTik total download bytes limit",
        },
        {
            "name": "Mikrotik-Xmit-Limit",
            "vendor": "Mikrotik",
            "type": "integer",
            "description": "MikroTik total upload bytes limit",
        },
    ]

    attr_created = 0
    attr_skipped = 0

    for attr_data in RFC_ATTRIBUTES:
        stmt = select(RadiusDictionaryAttribute).where(
            RadiusDictionaryAttribute.vendor == attr_data["vendor"],
            RadiusDictionaryAttribute.name == attr_data["name"],
        )
        result = await session.execute(stmt)
        if result.scalars().first():
            attr_skipped += 1
            continue

        attr = RadiusDictionaryAttribute(
            name=attr_data["name"],
            vendor=attr_data["vendor"],
            type=attr_data["type"],
            has_values=attr_data.get("has_values", False),
            description=attr_data.get("description"),
            is_common=attr_data.get("is_common", False),
            is_seeded=True,
        )
        session.add(attr)
        attr_created += 1

    if attr_created:
        await session.flush()

    # Now seed dictionary values for enum-type attributes
    # First, build a lookup of attribute IDs by (vendor, name)
    ENUM_VALUES = {
        ("Standard", "Service-Type"): [
            ("Login-User", "1"),
            ("Framed-User", "2"),
            ("Callback-Login-User", "3"),
            ("Callback-Framed-User", "4"),
            ("Authenticate-Only", "8"),
        ],
        ("Standard", "Acct-Status-Type"): [
            ("Start", "1"),
            ("Stop", "2"),
            ("Interim-Update", "3"),
            ("Accounting-On", "7"),
            ("Accounting-Off", "8"),
        ],
        ("Standard", "Acct-Terminate-Cause"): [
            ("User-Request", "1"),
            ("Lost-Carrier", "2"),
            ("Lost-Service", "3"),
            ("Idle-Timeout", "4"),
            ("Session-Timeout", "5"),
            ("Admin-Reset", "6"),
            ("Admin-Reboot", "7"),
            ("NAS-Error", "9"),
            ("NAS-Reboot", "11"),
        ],
        ("Standard", "Framed-Protocol"): [
            ("PPP", "1"),
            ("SLIP", "2"),
        ],
    }

    val_created = 0
    val_skipped = 0

    for (vendor, attr_name), values in ENUM_VALUES.items():
        # Find parent attribute
        stmt = select(RadiusDictionaryAttribute).where(
            RadiusDictionaryAttribute.vendor == vendor,
            RadiusDictionaryAttribute.name == attr_name,
        )
        result = await session.execute(stmt)
        parent = result.scalars().first()
        if not parent:
            logger.warning(
                "seed.dict_value.parent_missing",
                vendor=vendor,
                name=attr_name,
            )
            continue

        for value_name, value_data in values:
            stmt = select(RadiusDictionaryValue).where(
                RadiusDictionaryValue.attribute_id == parent.id,
                RadiusDictionaryValue.value_name == value_name,
            )
            result = await session.execute(stmt)
            if result.scalars().first():
                val_skipped += 1
                continue

            session.add(
                RadiusDictionaryValue(
                    attribute_id=parent.id,
                    value_name=value_name,
                    value_data=value_data,
                ),
            )
            val_created += 1

    if val_created:
        await session.flush()

    return {
        "attributes_created": attr_created,
        "attributes_skipped": attr_skipped,
        "values_created": val_created,
        "values_skipped": val_skipped,
    }


# =============================================================================
# 5. DEFAULT INTERNET PLANS & BANDWIDTH PROFILES
# =============================================================================


async def seed_internet_plans(session: AsyncSession) -> dict[str, int]:
    """Seed default internet plans and bandwidth profiles. Idempotent."""
    from app.domains.billing.models.billing import (
        BandwidthProfile,
        InternetPlan,
        PlanType,
    )

    BANDWIDTH_PROFILES = [
        {
            "name": "Student Basic",
            "download_limit_kbps": 5120,  # 5 Mbps
            "upload_limit_kbps": 2048,  # 2 Mbps
            "allow_burst": True,
            "burst_download_kbps": 10240,  # 10 Mbps burst
            "burst_upload_kbps": 4096,  # 4 Mbps burst
            "burst_threshold_download_kbps": 4096,
            "burst_threshold_upload_kbps": 1536,
            "burst_time_seconds": 30,
            "priority": 6,
            "description": "Default bandwidth for students",
        },
        {
            "name": "Staff Standard",
            "download_limit_kbps": 20480,  # 20 Mbps
            "upload_limit_kbps": 10240,  # 10 Mbps
            "allow_burst": True,
            "burst_download_kbps": 51200,  # 50 Mbps burst
            "burst_upload_kbps": 25600,  # 25 Mbps burst
            "burst_threshold_download_kbps": 15360,
            "burst_threshold_upload_kbps": 7680,
            "burst_time_seconds": 30,
            "priority": 4,
            "description": "Default bandwidth for staff and lecturers",
        },
        {
            "name": "VIP Unlimited",
            "download_limit_kbps": 102400,  # 100 Mbps
            "upload_limit_kbps": 51200,  # 50 Mbps
            "allow_burst": False,
            "priority": 1,
            "description": "Premium bandwidth for VIPs",
        },
        {
            "name": "Guest Limited",
            "download_limit_kbps": 15360,  # 15 Mbps (Upgraded as per User Request)
            "upload_limit_kbps": 4096,   # 4 Mbps
            "allow_burst": True,
            "burst_download_kbps": 20480,  # 20 Mbps burst
            "burst_upload_kbps": 8192,   # 8 Mbps burst
            "burst_threshold_download_kbps": 10240,
            "burst_threshold_upload_kbps": 3072,
            "burst_time_seconds": 15,
            "priority": 8,
            "description": "Upgraded guest bandwidth (15Mbps)",
        },
    ]

    bp_created = 0
    bp_skipped = 0
    bp_map: dict[str, int] = {}

    for bp_data in BANDWIDTH_PROFILES:
        stmt = select(BandwidthProfile).where(BandwidthProfile.name == bp_data["name"])
        result = await session.execute(stmt)
        existing = result.scalars().first()
        if existing:
            # [2026-05-10] CNIAP-Admin
            # CHANGE: Update existing Guest profile if found (Idempotent update)
            if bp_data["name"] == "Guest Limited":
                existing.download_limit_kbps = bp_data["download_limit_kbps"]
                existing.upload_limit_kbps = bp_data["upload_limit_kbps"]
                session.add(existing)
            bp_map[bp_data["name"]] = existing.id
            bp_skipped += 1
            continue

        bp = BandwidthProfile(**bp_data)
        session.add(bp)
        bp_created += 1

    if bp_created:
        await session.flush()
        # Re-fetch to get IDs
        for bp_data in BANDWIDTH_PROFILES:
            if bp_data["name"] not in bp_map:
                stmt = select(BandwidthProfile).where(
                    BandwidthProfile.name == bp_data["name"],
                )
                result = await session.execute(stmt)
                obj = result.scalars().first()
                if obj:
                    bp_map[bp_data["name"]] = obj.id

    INTERNET_PLANS = [
        {
            "name": "Mahasiswa",
            "slug": "mahasiswa",
            "type": PlanType.UNLIMITED,
            "description": "Paket internet mahasiswa kampus",
            "bandwidth_profile_name": "Student Basic",
            "price": 0,
            "validity_days": 180,
            "simultaneous_use": 2,
            "is_active": True,
        },
        {
            "name": "Dosen & Staff",
            "slug": "dosen-staff",
            "type": PlanType.UNLIMITED,
            "description": "Paket internet dosen dan staff",
            "bandwidth_profile_name": "Staff Standard",
            "price": 0,
            "validity_days": 365,
            "simultaneous_use": 3,
            "is_active": True,
        },
        {
            "name": "Tamu / Guest",
            "slug": "tamu-guest",
            "type": PlanType.PREPAID_TIME,
            "description": "Paket internet tamu terbatas",
            "bandwidth_profile_name": "Guest Limited",
            "price": 0,
            "validity_days": 1,
            "max_session_seconds": 28800,  # 8 hours
            "simultaneous_use": 1,
            "is_active": True,
        },
        {
            "name": "VIP / Pimpinan",
            "slug": "vip-pimpinan",
            "type": PlanType.UNLIMITED,
            "description": "Paket premium tanpa batas",
            "bandwidth_profile_name": "VIP Unlimited",
            "price": 0,
            "validity_days": 365,
            "simultaneous_use": 5,
            "is_active": True,
        },
    ]

    plan_created = 0
    plan_skipped = 0

    for plan_data in INTERNET_PLANS:
        stmt = select(InternetPlan).where(InternetPlan.slug == plan_data["slug"])
        result = await session.execute(stmt)
        if result.scalars().first():
            plan_skipped += 1
            continue

        bp_name = plan_data.pop("bandwidth_profile_name")
        bp_id = bp_map.get(bp_name)
        plan = InternetPlan(**plan_data)
        if bp_id:
            plan.bandwidth_profile_id = bp_id
        session.add(plan)
        plan_created += 1

    if plan_created:
        await session.flush()

    return {
        "bandwidth_created": bp_created,
        "bandwidth_skipped": bp_skipped,
        "plans_created": plan_created,
        "plans_skipped": plan_skipped,
    }


# =============================================================================
# 6. DEFAULT POLICIES
# =============================================================================

async def seed_default_policies(session: AsyncSession) -> dict[str, int]:
    from sqlalchemy import select

    from app.domains.policy.models.policy import (
        PolicyEffect,
        PolicyRule,
        PolicyScope,
    )
    DEFAULT_POLICIES = [
        {
            "name": "System: Auto-Disconnect Oldest Session",
            "slug": "system-auto-disconnect-oldest",
            "description": "Automatically disconnects the oldest session when the simultaneous-use limit is exceeded, if enabled on the profile.",
            "scope": PolicyScope.ACCOUNTING,
            "effect": PolicyEffect.PERMIT,
            "priority": 10,
            "is_active": True,
            "conditions": {
                "operator": "AND",
                "rules": [
                    {"field": "Profile-Auto-Disconnect-Oldest", "operator": "eq", "value": "true"},
                    {"field": "Session-Count", "operator": "gt", "value": "{{Profile-Simultaneous-Use}}"},
                ],
            },
            "actions": [
                {
                    "type": "radius_coa_disconnect_oldest",
                    "limit": "{{Profile-Simultaneous-Use}}",
                },
            ],
            "tags": ["system", "qos", "auto-disconnect"],
        },
        {
            "name": "System: Dynamic Bandwidth Splitting",
            "slug": "system-dynamic-bandwidth-split",
            "description": "Dynamically divides bandwidth among all active sessions if enabled on the profile.",
            "scope": PolicyScope.ACCOUNTING,
            "effect": PolicyEffect.PERMIT,
            "priority": 20,
            "is_active": True,
            "conditions": {
                "operator": "AND",
                "rules": [
                    {"field": "Profile-Dynamic-Bandwidth-Split", "operator": "eq", "value": "true"},
                    {"field": "Session-Count", "operator": "gt", "value": "0"},
                ],
            },
            "actions": [
                {
                    "type": "bandwidth_limit_dynamic",
                    "profile_id": "{{Profile-Bandwidth-ID}}",
                },
            ],
            "tags": ["system", "qos", "bandwidth-split"],
        },
    ]

    created = 0
    skipped = 0

    for policy_data in DEFAULT_POLICIES:
        stmt = select(PolicyRule).where(PolicyRule.slug == policy_data["slug"])
        result = await session.execute(stmt)
        if result.scalars().first():
            skipped += 1
            continue

        policy = PolicyRule(**policy_data)
        session.add(policy)
        created += 1

    if created:
        await session.flush()

    return {"created": created, "skipped": skipped}


# =============================================================================
# MAIN SEED RUNNER
# =============================================================================


async def run_all_seeds() -> dict:
    """Execute all seed functions in order. Called from app startup.
    Uses a single transaction — all or nothing.
    """
    results = {}

    async with async_session_factory() as session:
        try:
            # 1. Roles
            results["roles"] = await seed_roles(session)
            logger.info("seed.roles.done", **results["roles"])

            # 2. Feature Flags
            results["feature_flags"] = await seed_feature_flags(session)
            logger.info("seed.feature_flags.done", **results["feature_flags"])

            # 3. System Settings
            results["system_settings"] = await seed_system_settings(session)
            logger.info("seed.system_settings.done", **results["system_settings"])

            # 4. RADIUS Dictionary
            results["radius_dictionary"] = await seed_radius_dictionary(session)
            logger.info("seed.radius_dictionary.done", **results["radius_dictionary"])

            # 5. Internet Plans + Bandwidth Profiles
            results["internet_plans"] = await seed_internet_plans(session)
            logger.info("seed.internet_plans.done", **results["internet_plans"])

            # 6. Default Policies
            results["default_policies"] = await seed_default_policies(session)
            logger.info("seed.default_policies.done", **results["default_policies"])

            # Commit all at once
            await session.commit()

            total_created = sum(
                v.get("created", 0)
                + v.get("attributes_created", 0)
                + v.get("values_created", 0)
                + v.get("bandwidth_created", 0)
                + v.get("plans_created", 0)
                for v in results.values()
            )
            logger.info("seed.all.complete", total_created=total_created)

        except Exception:
            await session.rollback()
            logger.exception("seed.all.failed")
            raise

    return results
