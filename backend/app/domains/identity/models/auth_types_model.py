# [CRITICAL] Do NOT use '' here.
"""
Authentication Types - CNIAP Enterprise v2.3.0
Standard: Zero Trust RBAC (Granular Permissions).
Enhanced: OWASP ASVS V4 Compliance + Audit Trail.
"""

# We explicitly use typing classes to ensure maximum compatibility with
# SQLModel/Pydantic serialization without future annotations.

from enum import StrEnum
from typing import TYPE_CHECKING

from structlog import get_logger

if TYPE_CHECKING:
    from collections.abc import Iterable, Mapping, Sequence

# Logger untuk tracking anomali permission
logger = get_logger(__name__)


class Permission(StrEnum):
    """
    Daftar izin atomik (granular permissions) untuk CNIAP Enterprise.

    Prinsip Desain (Zero Trust):
    - **Explicit Trust**: Hanya string yang terdaftar di sini yang valid.
    - **Least Privilege**: Role disusun dari kombinasi izin terkecil.
    - **Immutable Contract**: String value disimpan di DB & Token JWT.

    OWASP ASVS V4 Compliance:
    - V4.1.1: Access control enforcement at trusted service layer
    - V4.1.3: Principle of least privilege
    - V4.1.5: Access controls fail securely
    """

    # =========================
    # 1. IAM / ADMIN ACCOUNT (Identity)
    # =========================
    IAM_READ = "iam:read"
    IAM_WRITE = "iam:write"
    IAM_ROLE_MANAGE = "iam:role"  # [CRITICAL] OWASP ASVS V4.2.1
    IAM_LOCK_CONTROL = "iam:lock"  # [CRITICAL]
    IAM_AUDIT_READ = "iam:audit"
    IAM_MFA_MANAGE = "iam:mfa"  # [NEW] OWASP ASVS V2.8.1
    IAM_SESSION_MANAGE = "iam:session"  # [NEW] Session revocation

    # =========================
    # 2. RADIUS / AAA CORE (Network Access)
    # =========================
    RADIUS_READ = "radius:read"
    RADIUS_WRITE = "radius:write"
    RADIUS_COA = "radius:coa"  # [CRITICAL] Dynamic Authorization
    RADIUS_PROFILE_MANAGE = "radius:profile"
    RADIUS_IPPOOL_MANAGE = "radius:ippool"
    RADIUS_ENDPOINT_MANAGE = "radius:endpoint"
    RADIUS_TEST_AUTH = "radius:test_auth"

    # =========================
    # 3. DEVICE / TOPOLOGY (Infrastructure)
    # =========================
    DEVICE_READ = "device:read"
    DEVICE_WRITE = "device:write"
    DEVICE_CONFIG = "device:config"  # [CRITICAL]
    DEVICE_REBOOT = "device:reboot"  # [NEW] [CRITICAL]
    TOPOLOGY_READ = "topology:read"
    TOPOLOGY_WRITE = "topology:write"
    TOPOLOGY_TAG_MANAGE = "topology:tag"

    # =========================
    # 4. BILLING & VOUCHER (Finance)
    # =========================
    BILLING_READ = "billing:read"
    BILLING_WRITE = "billing:write"
    BILLING_VOID = "billing:void"  # [CRITICAL] SOX Compliance
    VOUCHER_GENERATE = "voucher:generate"
    VOUCHER_PRINT = "voucher:print"
    VOUCHER_VOID = "voucher:void"  # [NEW] [CRITICAL]

    # =========================
    # 5. POLICY ENGINE (Logic)
    # =========================
    POLICY_READ = "policy:read"
    POLICY_WRITE = "policy:write"  # [CRITICAL]
    POLICY_DELETE = "policy:delete"  # [CRITICAL] Remove policy from devices

    # =========================
    # 6. SYSTEM & MAINTENANCE (Operations)
    # =========================
    SYSTEM_READ = "system:read"
    SYSTEM_MAINTENANCE = "system:maint"  # [CRITICAL]
    SYSTEM_BACKUP = "system:backup"
    SYSTEM_RESTORE = "system:restore"  # [CRITICAL] OWASP ASVS V9.2.1
    SYSTEM_LOGS_VIEW = "system:logs"  # [NEW]
    SYSTEM_HEALTH_VIEW = "system:health"  # [NEW]

    # =========================
    # 7. INTEGRATIONS (API/Webhooks)
    # =========================
    INTEGRATION_READ = "integration:read"
    INTEGRATION_WRITE = "integration:write"
    INTEGRATION_SECRET_VIEW = "integration:secret"  # nosec B105

    # =========================
    # 8. TELEMETRY & AUDIT (Observability)
    # =========================
    TELEMETRY_READ = "telemetry:read"
    TELEMETRY_WRITE = "telemetry:write"
    TELEMETRY_SILENCE = "telemetry:silence"
    AUDIT_READ = "audit:read"  # OWASP ASVS V7.1.1
    AUDIT_EXPORT = "audit:export"  # [CRITICAL]
    AUDIT_DELETE = "audit:delete"  # [NEW] [CRITICAL] Compliance only

    # =========================
    # 9. AUTOMATION JOBS
    # =========================
    JOB_READ = "job:read"
    JOB_RUN = "job:run"
    JOB_CANCEL = "job:cancel"
    JOB_SCHEDULE = "job:schedule"

    # =========================
    # 10. REPORTING
    # =========================
    REPORT_READ = "report:read"
    REPORT_EXPORT = "report:export"
    REPORT_SHARE = "report:share"
    REPORT_DELETE = "report:delete"  # [NEW]

    # =========================
    # 11. GENERAL SETTINGS
    # =========================
    SETTINGS_READ = "settings:read"
    SETTINGS_WRITE = "settings:write"
    SETTINGS_SECURITY = "settings:security"  # [CRITICAL] OWASP ASVS V14.1.1

    # =========================
    # 12. USER DATA PRIVACY (GDPR/CCPA)
    # =========================
    PRIVACY_READ = "privacy:read"  # [NEW] View PII
    PRIVACY_EXPORT = "privacy:export"  # [NEW] Data portability
    PRIVACY_DELETE = "privacy:delete"  # [NEW] [CRITICAL] Right to be forgotten
    PRIVACY_ANONYMIZE = "privacy:anonymize"  # [NEW] [CRITICAL]

    # =========================
    # 13. ANALYTICS / INTELLIGENCE
    # =========================
    ANALYTICS_READ = "analytics:read"  # View dashboards & reports
    ANALYTICS_WRITE = "analytics:write"  # Modify thresholds & configs
    ANALYTICS_EXPORT = "analytics:export"  # Export data & reports
    ANALYTICS_MODEL_TRAIN = "analytics:model"  # [CRITICAL] Train/deploy ML models

    # =========================
    # 14. FEATURE MANAGEMENT
    # =========================
    FEATURE_READ = "feature:read"  # View feature flags
    FEATURE_TOGGLE = "feature:toggle"  # [CRITICAL] Enable/disable features (SuperAdmin)

    # =========================
    # 15. MONITORING / ZABBIX (Single Pane of Glass)
    # =========================
    MONITORING_READ = "monitoring:read"  # View hosts, problems, metrics
    MONITORING_ACKNOWLEDGE = "monitoring:ack"  # Acknowledge alerts
    MONITORING_CONFIG = "monitoring:config"  # [CRITICAL] Edit Zabbix hosts/triggers
    MONITORING_SYNC = "monitoring:sync"  # [CRITICAL] Trigger NAS→Zabbix sync
    MONITORING_EMBED = "monitoring:embed"  # [CRITICAL] Access embedded Zabbix Web

    # =========================
    # 16. INFRASTRUCTURE (Backend Systems Management)
    # =========================
    INFRA_READ = "infra:read"  # View Redis, RabbitMQ, DB stats
    INFRA_MANAGE = "infra:manage"  # [CRITICAL] Redis flush, RMQ purge
    INFRA_EMBED = "infra:embed"  # [CRITICAL] Access embedded mgmt UIs
    INFRA_BACKUP = "infra:backup"  # [CRITICAL] Trigger DB backup/restore
    INFRA_LOGS = "infra:logs"  # View infrastructure logs

    # =========================
    # 17. SECURITY OPERATIONS (SOC)
    # =========================
    SECURITY_READ = "security:read"  # View security alerts, spoofing detection
    SECURITY_WRITE = (
        "security:write"  # [CRITICAL] Trigger security scans, block entities
    )


# ==============================================================================
#  HELPER COLLECTIONS (Fast Lookup)
# ==============================================================================

ALL_PERMISSIONS: tuple[Permission, ...] = tuple(Permission)

PERMISSION_BY_VALUE: Mapping[str, Permission] = {
    perm.value: perm for perm in ALL_PERMISSIONS
}

PERMISSION_GROUPS: Mapping[str, list[Permission]] = {
    "iam": [
        Permission.IAM_READ,
        Permission.IAM_WRITE,
        Permission.IAM_ROLE_MANAGE,
        Permission.IAM_LOCK_CONTROL,
        Permission.IAM_AUDIT_READ,
        Permission.IAM_MFA_MANAGE,
        Permission.IAM_SESSION_MANAGE,
    ],
    "radius_core": [
        Permission.RADIUS_READ,
        Permission.RADIUS_WRITE,
        Permission.RADIUS_COA,
        Permission.RADIUS_PROFILE_MANAGE,
        Permission.RADIUS_IPPOOL_MANAGE,
        Permission.RADIUS_ENDPOINT_MANAGE,
        Permission.RADIUS_TEST_AUTH,
    ],
    "billing": [
        Permission.BILLING_READ,
        Permission.BILLING_WRITE,
        Permission.BILLING_VOID,
        Permission.VOUCHER_GENERATE,
        Permission.VOUCHER_PRINT,
        Permission.VOUCHER_VOID,
    ],
    "policy": [
        Permission.POLICY_READ,
        Permission.POLICY_WRITE,
        Permission.POLICY_DELETE,
    ],
    "topology": [
        Permission.DEVICE_READ,
        Permission.DEVICE_WRITE,
        Permission.DEVICE_CONFIG,
        Permission.DEVICE_REBOOT,
        Permission.TOPOLOGY_READ,
        Permission.TOPOLOGY_WRITE,
        Permission.TOPOLOGY_TAG_MANAGE,
    ],
    "system": [
        Permission.SYSTEM_READ,
        Permission.SYSTEM_MAINTENANCE,
        Permission.SYSTEM_BACKUP,
        Permission.SYSTEM_RESTORE,
        Permission.SYSTEM_LOGS_VIEW,
        Permission.SYSTEM_HEALTH_VIEW,
        Permission.INTEGRATION_READ,
        Permission.INTEGRATION_WRITE,
        Permission.INTEGRATION_SECRET_VIEW,
    ],
    "telemetry": [
        Permission.TELEMETRY_READ,
        Permission.TELEMETRY_WRITE,
        Permission.TELEMETRY_SILENCE,
        Permission.AUDIT_READ,
        Permission.AUDIT_EXPORT,
        Permission.AUDIT_DELETE,
    ],
    "automation": [
        Permission.JOB_READ,
        Permission.JOB_RUN,
        Permission.JOB_CANCEL,
        Permission.JOB_SCHEDULE,
    ],
    "reporting": [
        Permission.REPORT_READ,
        Permission.REPORT_EXPORT,
        Permission.REPORT_SHARE,
        Permission.REPORT_DELETE,
    ],
    "settings": [
        Permission.SETTINGS_READ,
        Permission.SETTINGS_WRITE,
        Permission.SETTINGS_SECURITY,
    ],
    "privacy": [
        Permission.PRIVACY_READ,
        Permission.PRIVACY_EXPORT,
        Permission.PRIVACY_DELETE,
        Permission.PRIVACY_ANONYMIZE,
    ],
    "analytics": [
        Permission.ANALYTICS_READ,
        Permission.ANALYTICS_WRITE,
        Permission.ANALYTICS_EXPORT,
        Permission.ANALYTICS_MODEL_TRAIN,
    ],
    "feature": [
        Permission.FEATURE_READ,
        Permission.FEATURE_TOGGLE,
    ],
    "monitoring": [
        Permission.MONITORING_READ,
        Permission.MONITORING_ACKNOWLEDGE,
        Permission.MONITORING_CONFIG,
        Permission.MONITORING_SYNC,
        Permission.MONITORING_EMBED,
    ],
    "infrastructure": [
        Permission.INFRA_READ,
        Permission.INFRA_MANAGE,
        Permission.INFRA_EMBED,
        Permission.INFRA_BACKUP,
        Permission.INFRA_LOGS,
    ],
}

# [ZERO TRUST] Critical Permissions - Require MFA + Audit
CRITICAL_PERMISSIONS: set[Permission] = {
    Permission.IAM_ROLE_MANAGE,
    Permission.IAM_LOCK_CONTROL,
    Permission.RADIUS_COA,
    Permission.DEVICE_CONFIG,
    Permission.DEVICE_REBOOT,
    Permission.BILLING_VOID,
    Permission.VOUCHER_VOID,
    Permission.POLICY_WRITE,
    Permission.POLICY_DELETE,
    Permission.SYSTEM_MAINTENANCE,
    Permission.SYSTEM_RESTORE,
    Permission.SETTINGS_SECURITY,
    Permission.INTEGRATION_SECRET_VIEW,
    Permission.AUDIT_DELETE,
    Permission.PRIVACY_DELETE,
    Permission.PRIVACY_ANONYMIZE,
    Permission.ANALYTICS_MODEL_TRAIN,
    Permission.FEATURE_TOGGLE,
    # [NEW] Single Pane of Glass - Critical Operations
    Permission.MONITORING_CONFIG,
    Permission.MONITORING_SYNC,
    Permission.MONITORING_EMBED,
    Permission.INFRA_MANAGE,
    Permission.INFRA_EMBED,
    Permission.INFRA_BACKUP,
}

# [OWASP ASVS V4.1.3] Permission Dependencies (Hierarchical)
PERMISSION_DEPENDENCIES: Mapping[Permission, list[Permission]] = {
    Permission.IAM_WRITE: [Permission.IAM_READ],
    Permission.RADIUS_WRITE: [Permission.RADIUS_READ],
    Permission.BILLING_WRITE: [Permission.BILLING_READ],
    Permission.DEVICE_WRITE: [Permission.DEVICE_READ],
    Permission.TOPOLOGY_WRITE: [Permission.TOPOLOGY_READ],
    Permission.POLICY_WRITE: [Permission.POLICY_READ],
    Permission.POLICY_DELETE: [Permission.POLICY_READ, Permission.POLICY_WRITE],
    Permission.IAM_ROLE_MANAGE: [Permission.IAM_READ, Permission.IAM_WRITE],
    Permission.DEVICE_CONFIG: [Permission.DEVICE_READ, Permission.DEVICE_WRITE],
    Permission.BILLING_VOID: [Permission.BILLING_READ, Permission.BILLING_WRITE],
    Permission.SYSTEM_RESTORE: [Permission.SYSTEM_READ, Permission.SYSTEM_BACKUP],
    Permission.AUDIT_EXPORT: [Permission.AUDIT_READ],
    Permission.AUDIT_DELETE: [Permission.AUDIT_READ],
    Permission.PRIVACY_EXPORT: [Permission.PRIVACY_READ],
    Permission.PRIVACY_DELETE: [Permission.PRIVACY_READ],
    Permission.PRIVACY_ANONYMIZE: [Permission.PRIVACY_READ],
}

# [SECURITY] Read-only permissions
READ_ONLY_PERMISSIONS: set[Permission] = {
    Permission.IAM_READ,
    Permission.IAM_AUDIT_READ,
    Permission.RADIUS_READ,
    Permission.DEVICE_READ,
    Permission.TOPOLOGY_READ,
    Permission.BILLING_READ,
    Permission.POLICY_READ,
    Permission.SYSTEM_READ,
    Permission.SYSTEM_LOGS_VIEW,
    Permission.SYSTEM_HEALTH_VIEW,
    Permission.INTEGRATION_READ,
    Permission.TELEMETRY_READ,
    Permission.AUDIT_READ,
    Permission.JOB_READ,
    Permission.REPORT_READ,
    Permission.SETTINGS_READ,
    Permission.PRIVACY_READ,
}


# ==============================================================================
#  HELPER FUNCTIONS
# ==============================================================================


def parse_permission_codes(codes: Sequence[str]) -> set[Permission]:
    """Mengubah list string menjadi set Enum Permission."""
    result: set[Permission] = set()
    for code in codes:
        perm = PERMISSION_BY_VALUE.get(code)
        if perm is None:
            logger.warning("auth.unknown_permission_code", code=code)
            continue
        result.add(perm)
    return result


def permissions_to_codes(perms: Iterable[Permission]) -> list[str]:
    """Konversi Enum ke list string untuk database."""
    return [p.value for p in perms]


def is_critical_permission(permission: Permission | str) -> bool:
    """Cek apakah permission termasuk kategori berbahaya."""
    if isinstance(permission, str) and permission not in PERMISSION_BY_VALUE:
        # If it's a raw string not in our Enum, it could be an unknown code
        # But if it IS an Enum object, it will be in CRITICAL_PERMISSIONS if we check directly
        perm_obj = PERMISSION_BY_VALUE.get(permission)
        return perm_obj in CRITICAL_PERMISSIONS if perm_obj else False
    return permission in CRITICAL_PERMISSIONS


def is_read_only_permission(permission: Permission | str) -> bool:
    """Check if permission is read-only."""
    if isinstance(permission, str) and permission not in PERMISSION_BY_VALUE:
        perm_obj = PERMISSION_BY_VALUE.get(permission)
        return perm_obj in READ_ONLY_PERMISSIONS if perm_obj else False
    return permission in READ_ONLY_PERMISSIONS


def get_permissions_for_groups(group_keys: Iterable[str]) -> set[Permission]:
    """Mengambil semua permission dari grup."""
    result: set[Permission] = set()
    for key in group_keys:
        perms = PERMISSION_GROUPS.get(key, [])
        result.update(perms)
    return result


def validate_permission_dependencies(
    permissions: Iterable[Permission],
) -> tuple[bool, list[str]]:
    """Validate permission dependencies."""
    perm_set = set(permissions)
    missing: list[str] = []
    for perm in perm_set:
        required = PERMISSION_DEPENDENCIES.get(perm, [])
        for req in required:
            if req not in perm_set:
                missing.append(f"{perm.value} requires {req.value}")
    return len(missing) == 0, missing


def get_permission_level(permission: Permission) -> str:
    """Classify permission level for UI."""
    if permission in CRITICAL_PERMISSIONS:
        return "critical"
    if permission in READ_ONLY_PERMISSIONS:
        return "read"
    return "write"


def get_all_required_permissions(permission: Permission) -> set[Permission]:
    """Get all permissions required including transitive."""
    result = {permission}
    to_process = [permission]
    while to_process:
        current = to_process.pop()
        deps = PERMISSION_DEPENDENCIES.get(current, [])
        for dep in deps:
            if dep not in result:
                result.add(dep)
                to_process.append(dep)
    return result
