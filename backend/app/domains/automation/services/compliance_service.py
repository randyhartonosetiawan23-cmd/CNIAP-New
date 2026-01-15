"""
Configuration Compliance Service.

Checks device configurations against golden config standards.

Standards:
- STIG/CIS compliance checks
- Drift detection
- Automated remediation via AWX
"""

from __future__ import annotations

import re
from datetime import UTC, datetime
from enum import Enum
from typing import Any

from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from structlog import get_logger

logger = get_logger("service.compliance")


# ==============================================================================
# ENUMS & RULES
# ==============================================================================


class ComplianceSeverity(str, Enum):
    """Compliance violation severity."""

    CRITICAL = "critical"
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"
    INFO = "info"


class ComplianceRule(BaseModel):
    """A compliance check rule."""

    id: str
    name: str
    description: str
    vendor: str  # cisco, juniper, mikrotik, all
    severity: ComplianceSeverity
    check_type: str  # must_exist, must_not_exist, regex_match
    pattern: str
    remediation: str | None = None


# Pre-defined compliance rules
COMPLIANCE_RULES: list[ComplianceRule] = [
    # Cisco IOS Rules
    ComplianceRule(
        id="CIS-CISCO-001",
        name="Password Encryption",
        description="Ensure service password-encryption is enabled",
        vendor="cisco",
        severity=ComplianceSeverity.HIGH,
        check_type="must_exist",
        pattern="service password-encryption",
        remediation="service password-encryption",
    ),
    ComplianceRule(
        id="CIS-CISCO-002",
        name="SSH Version 2",
        description="Ensure SSH version 2 is configured",
        vendor="cisco",
        severity=ComplianceSeverity.HIGH,
        check_type="must_exist",
        pattern="ip ssh version 2",
        remediation="ip ssh version 2",
    ),
    ComplianceRule(
        id="CIS-CISCO-003",
        name="Disable HTTP Server",
        description="Ensure HTTP server is disabled",
        vendor="cisco",
        severity=ComplianceSeverity.MEDIUM,
        check_type="must_exist",
        pattern="no ip http server",
        remediation="no ip http server",
    ),
    ComplianceRule(
        id="CIS-CISCO-004",
        name="VTY Access Control",
        description="Ensure VTY lines have access-class configured",
        vendor="cisco",
        severity=ComplianceSeverity.HIGH,
        check_type="regex_match",
        pattern=r"line vty.*\n.*access-class",
        remediation="Configure access-class on VTY lines",
    ),
    ComplianceRule(
        id="CIS-CISCO-005",
        name="Enable Logging",
        description="Ensure logging is enabled",
        vendor="cisco",
        severity=ComplianceSeverity.MEDIUM,
        check_type="must_exist",
        pattern="logging buffered",
        remediation="logging buffered 16384 informational",
    ),
    ComplianceRule(
        id="STIG-CISCO-001",
        name="Banner Motd",
        description="Ensure MOTD banner is configured",
        vendor="cisco",
        severity=ComplianceSeverity.LOW,
        check_type="must_exist",
        pattern="banner motd",
        remediation="banner motd ^Cauthorized access only^C",
    ),
    # Juniper Rules
    ComplianceRule(
        id="CIS-JUNOS-001",
        name="Root Authentication",
        description="Ensure root authentication is configured",
        vendor="juniper",
        severity=ComplianceSeverity.CRITICAL,
        check_type="must_exist",
        pattern="set system root-authentication",
        remediation="set system root-authentication encrypted-password",
    ),
    ComplianceRule(
        id="CIS-JUNOS-002",
        name="SSH Root Login",
        description="Ensure SSH root login is disabled",
        vendor="juniper",
        severity=ComplianceSeverity.HIGH,
        check_type="must_exist",
        pattern="set system services ssh root-login deny",
        remediation="set system services ssh root-login deny",
    ),
    # MikroTik Rules
    ComplianceRule(
        id="CIS-MIKROTIK-001",
        name="Disable Telnet",
        description="Ensure Telnet service is disabled",
        vendor="mikrotik",
        severity=ComplianceSeverity.HIGH,
        check_type="must_exist",
        pattern="disabled=yes.*service=telnet",
        remediation="/ip service disable telnet",
    ),
    ComplianceRule(
        id="CIS-MIKROTIK-002",
        name="Firewall Drop Invalid",
        description="Ensure firewall drops invalid connections",
        vendor="mikrotik",
        severity=ComplianceSeverity.MEDIUM,
        check_type="must_exist",
        pattern="action=drop.*connection-state=invalid",
        remediation="/ip firewall filter add chain=input connection-state=invalid action=drop",
    ),
]


# ==============================================================================
# SCHEMAS
# ==============================================================================


class ComplianceViolation(BaseModel):
    """A compliance violation found."""

    rule_id: str
    rule_name: str
    severity: ComplianceSeverity
    description: str
    remediation: str | None = None


class ComplianceCheckResult(BaseModel):
    """Result of a compliance check."""

    device_id: int
    device_name: str
    vendor: str
    checked_at: datetime
    total_rules: int
    passed: int
    failed: int
    score: float  # 0-100
    violations: list[ComplianceViolation]


class ComplianceSummary(BaseModel):
    """Summary of compliance across devices."""

    total_devices: int
    compliant_devices: int
    non_compliant_devices: int
    average_score: float
    critical_violations: int
    high_violations: int


# ==============================================================================
# SERVICE
# ==============================================================================


class ComplianceService:
    """
    Configuration compliance checking service.

    Features:
    - Check config against security standards
    - Drift detection (compare to golden config)
    - Remediation suggestions
    - Compliance scoring
    """

    def __init__(self) -> None:
        self.rules = COMPLIANCE_RULES

    def get_rules_for_vendor(self, vendor: str) -> list[ComplianceRule]:
        """Get applicable rules for a vendor."""
        return [r for r in self.rules if r.vendor == vendor or r.vendor == "all"]

    async def check_compliance(
        self,
        session: AsyncSession,
        device_id: int,
        device_name: str,
        vendor: str,
        config_content: str,
    ) -> ComplianceCheckResult:
        """
        Run compliance checks on a device configuration.

        Args:
            session: Database session
            device_id: Device identifier
            device_name: Device hostname
            vendor: Device vendor (cisco, juniper, mikrotik)
            config_content: Device configuration to check

        Returns:
            Compliance check result with violations
        """
        rules = self.get_rules_for_vendor(vendor)
        violations: list[ComplianceViolation] = []
        passed = 0

        for rule in rules:
            is_compliant = self._check_rule(rule, config_content)

            if is_compliant:
                passed += 1
            else:
                violations.append(
                    ComplianceViolation(
                        rule_id=rule.id,
                        rule_name=rule.name,
                        severity=rule.severity,
                        description=rule.description,
                        remediation=rule.remediation,
                    )
                )

        total = len(rules)
        score = (passed / total * 100) if total > 0 else 100.0

        result = ComplianceCheckResult(
            device_id=device_id,
            device_name=device_name,
            vendor=vendor,
            checked_at=datetime.now(UTC),
            total_rules=total,
            passed=passed,
            failed=len(violations),
            score=round(score, 2),
            violations=violations,
        )

        logger.info(
            "compliance.check_completed",
            device_name=device_name,
            vendor=vendor,
            score=score,
            violations=len(violations),
        )

        return result

    def _check_rule(self, rule: ComplianceRule, config: str) -> bool:
        """Check a single rule against config."""
        if rule.check_type == "must_exist":
            return rule.pattern in config
        elif rule.check_type == "must_not_exist":
            return rule.pattern not in config
        elif rule.check_type == "regex_match":
            return bool(re.search(rule.pattern, config, re.MULTILINE | re.IGNORECASE))
        return True

    async def detect_drift(
        self,
        session: AsyncSession,
        device_id: int,
        device_name: str,
        current_config: str,
        golden_config: str,
    ) -> dict[str, Any]:
        """
        Detect configuration drift from golden config.

        Args:
            session: Database session
            device_id: Device identifier
            device_name: Device hostname
            current_config: Current running config
            golden_config: Expected golden config

        Returns:
            Drift report with differences
        """
        # Simple line-by-line comparison
        current_lines = set(current_config.strip().split("\n"))
        golden_lines = set(golden_config.strip().split("\n"))

        added = current_lines - golden_lines
        removed = golden_lines - current_lines

        has_drift = len(added) > 0 or len(removed) > 0

        logger.info(
            "compliance.drift_detected" if has_drift else "compliance.no_drift",
            device_name=device_name,
            added_lines=len(added),
            removed_lines=len(removed),
        )

        return {
            "device_id": device_id,
            "device_name": device_name,
            "has_drift": has_drift,
            "added_count": len(added),
            "removed_count": len(removed),
            "added_lines": list(added)[:20],  # Limit for response size
            "removed_lines": list(removed)[:20],
            "checked_at": datetime.now(UTC).isoformat(),
        }

    async def get_compliance_summary(
        self,
        session: AsyncSession,
        check_results: list[ComplianceCheckResult],
    ) -> ComplianceSummary:
        """Generate compliance summary from check results."""
        if not check_results:
            return ComplianceSummary(
                total_devices=0,
                compliant_devices=0,
                non_compliant_devices=0,
                average_score=0,
                critical_violations=0,
                high_violations=0,
            )

        total = len(check_results)
        compliant = sum(1 for r in check_results if r.score >= 80)
        avg_score = sum(r.score for r in check_results) / total

        critical = sum(
            1
            for r in check_results
            for v in r.violations
            if v.severity == ComplianceSeverity.CRITICAL
        )
        high = sum(
            1
            for r in check_results
            for v in r.violations
            if v.severity == ComplianceSeverity.HIGH
        )

        return ComplianceSummary(
            total_devices=total,
            compliant_devices=compliant,
            non_compliant_devices=total - compliant,
            average_score=round(avg_score, 2),
            critical_violations=critical,
            high_violations=high,
        )


# ==============================================================================
# SINGLETON
# ==============================================================================

compliance_service = ComplianceService()
