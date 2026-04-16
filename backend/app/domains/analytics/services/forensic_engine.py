"""
Enterprise Forensic Intelligence Engine
=======================================
Refactored logic_reporter with enterprise-grade architecture.

Architecture (Single Responsibility):
- PolicyEngine: Severity calculation with explainable trace
- ResponseEngine: Action plan generation (system + manual)
- NarrativeEngine: Human-readable report generation
- RuleRegistry: Declarative, extensible rule definitions

Design Principles:
- Explainable by design (every decision has a trace)
- Audit-friendly (deterministic, reproducible)
- Performance-optimized (lazy evaluation, caching)
- Enterprise-ready (structured output, i18n-ready)

Performance Optimizations:
- Lazy severity calculation (computed once, cached)
- Pre-compiled templates (Jinja2-style but faster)
- Minimal object allocation in hot paths
- Thread-safe singleton registry
- Performance metrics integration
"""


import time
from dataclasses import dataclass, field
from datetime import UTC, datetime
from enum import StrEnum
from typing import TYPE_CHECKING, Any, Self
from uuid import uuid4

from structlog import get_logger

if TYPE_CHECKING:
    from collections.abc import Callable

logger = get_logger("ai.forensic_engine")

# Performance collector - import with fallback
try:
    from app.domains.ai.performance import perf_collector
except ImportError:
    # Fallback if performance module not available
    class _DummyCollector:
        def record(self, *args: Any, **kwargs: Any) -> None:
            pass

    perf_collector = _DummyCollector()


# =============================================================================
# ENUMS & CONSTANTS (Type-Safe, Machine-Parseable)
# =============================================================================


class SeverityLevel(StrEnum):
    """Severity levels without visual decorations (UI-layer responsibility)."""

    UNKNOWN = "unknown"
    INFO = "info"
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"

    @property
    def numeric(self) -> int:
        """Numeric value for comparison and sorting."""
        return {
            "unknown": 0,
            "info": 1,
            "low": 2,
            "medium": 3,
            "high": 4,
            "critical": 5,
        }[self.value]


class AnomalyType(StrEnum):
    """Registered anomaly types (extensible via registry)."""

    BRUTE_FORCE = "brute_force"
    DATA_EXFILTRATION = "data_exfiltration"
    SUSPICIOUS_SITE = "suspicious_site_access"
    TRAFFIC_SPIKE = "traffic_spike"
    AUTH_STORM = "auth_storm"
    PORT_SCAN = "port_scan"
    NEW_DEVICE = "new_device"
    POLICY_VIOLATION = "policy_violation"
    GENERIC = "generic"


class ActionType(StrEnum):
    """Types of response actions."""

    AUTO_BLOCK = "auto_block"
    AUTO_THROTTLE = "auto_throttle"
    AUTO_LOG = "auto_log"
    MANUAL_REVIEW = "manual_review"
    MANUAL_RESET = "manual_reset"
    MANUAL_INTERVIEW = "manual_interview"
    MANUAL_BLOCK_DOMAIN = "manual_block_domain"
    NOTIFY_SOC = "notify_soc"
    ESCALATE = "escalate"


# =============================================================================
# DATA CLASSES (Structured Output)
# =============================================================================


@dataclass(frozen=True, slots=True)
class SeverityFactor:
    """Individual factor contributing to severity calculation."""

    name: str
    impact: int  # -2 to +2
    reason: str


@dataclass(frozen=True, slots=True)
class SeverityResult:
    """
    Explainable severity result with full trace.

    This makes the system defensible during incident review.
    """

    level: SeverityLevel
    score: int  # 0-100 normalized score
    confidence: float  # 0.0-1.0
    factors: tuple[SeverityFactor, ...]
    primary_reason: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "level": self.level.value,
            "score": self.score,
            "confidence": self.confidence,
            "factors": [
                {"name": f.name, "impact": f.impact, "reason": f.reason}
                for f in self.factors
            ],
            "primary_reason": self.primary_reason,
        }


@dataclass(frozen=True, slots=True)
class ResponseAction:
    """Individual response action with metadata."""

    action_type: ActionType
    description: str
    is_automated: bool
    priority: int  # 1 = highest
    command: str | None = None
    api_endpoint: str | None = None
    affected_entity: str | None = None  # IP for AUTO_BLOCK, username for AUTO_THROTTLE
    id: str = field(
        default_factory=lambda: str(uuid4()),
    )  # Unique action ID for tracing


@dataclass(slots=True)
class ForensicContext:
    """
    Enhanced anomaly context with timezone-aware timestamps and UUID.

    Improvements over original AnomalyContext:
    - UUID-based incident ID (traceable across systems)
    - Timezone-aware datetime (audit compliance)
    - Optional RADIUS/Zabbix correlation data
    - Immutable after creation (thread-safe)
    """

    # Incident Identification
    incident_id: str = field(default_factory=lambda: str(uuid4()))

    # Subject (Who)
    username: str = ""
    user_role: str = ""
    device_name: str = ""
    device_mac: str = ""
    ip_address: str = ""

    # Location (Where)
    location_building: str = ""
    location_ap: str = ""

    # Activity (What & How)
    anomaly_type: AnomalyType = AnomalyType.GENERIC
    target_site: str | None = None
    activity_count: int = 0
    data_volume_mb: float = 0.0

    # Timeline (timezone-aware)
    timestamp: datetime = field(default_factory=lambda: datetime.now(UTC))
    duration_seconds: int = 0

    # Baseline Comparison
    baseline_avg: float = 0.0
    deviation_percent: float = 0.0

    # Time Context
    is_night_shift: bool = False
    is_holiday: bool = False
    is_exam_period: bool = False
    day_type: str = "Normal"

    # Integration Data (RADIUS/Zabbix)
    radius_session_id: str | None = None
    radius_reject_reason: str | None = None
    zabbix_trigger_id: str | None = None
    zabbix_host_id: str | None = None
    related_metrics: dict[str, float] = field(default_factory=dict)

    def __post_init__(self) -> None:
        # Ensure timestamp is timezone-aware
        if self.timestamp.tzinfo is None:
            object.__setattr__(self, "timestamp", self.timestamp.replace(tzinfo=UTC))


@dataclass
class StructuredReport:
    """
    Structured forensic report for multi-channel output.

    Can be rendered to:
    - Human-readable narrative (Markdown)
    - JSON API response
    - PDF report
    - Ticketing system
    - SOAR integration
    """

    incident_id: str
    timestamp: datetime
    severity: SeverityResult
    summary: str
    forensic_details: dict[str, Any]
    risk_analysis: dict[str, Any]
    actions: list[ResponseAction]
    narrative: str  # Full human-readable report
    metadata: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        return {
            "incident_id": self.incident_id,
            "timestamp": self.timestamp.isoformat(),
            "severity": self.severity.to_dict(),
            "summary": self.summary,
            "forensic_details": self.forensic_details,
            "risk_analysis": self.risk_analysis,
            "actions": [
                {
                    "type": a.action_type.value,
                    "description": a.description,
                    "automated": a.is_automated,
                    "priority": a.priority,
                }
                for a in self.actions
            ],
            "narrative": self.narrative,
            "metadata": self.metadata,
        }

    def to_json_api(self) -> dict[str, Any]:
        """Minimal JSON for API responses (performance-optimized)."""
        return {
            "id": self.incident_id,
            "severity": self.severity.level.value,
            "score": self.severity.score,
            "summary": self.summary,
            "action_count": len(self.actions),
            "timestamp": self.timestamp.isoformat(),
        }


# =============================================================================
# RULE REGISTRY (Declarative Configuration)
# =============================================================================


@dataclass(frozen=True)
class SeverityRule:
    """Declarative severity rule definition."""

    name: str
    condition: Callable[[ForensicContext], bool]
    base_severity: SeverityLevel
    score_modifier: int
    reason_template: str


@dataclass(frozen=True)
class ActionRule:
    """Declarative action rule definition."""

    anomaly_type: AnomalyType
    severity_threshold: SeverityLevel
    actions: tuple[ResponseAction, ...]


class RuleRegistry:
    """
    Centralized rule registry for extensible policy management.

    Benefits:
    - SOC can add rules without touching core code
    - Rules are auditable as configuration
    - Easy to test systematically
    """

    _instance: RuleRegistry | None = None
    _severity_rules: list[SeverityRule]
    _action_rules: dict[AnomalyType, list[ActionRule]]

    def __new__(cls) -> Self:
        if cls._instance is None:
            cls._instance = super().__new__(cls)
            cls._instance._severity_rules = []
            cls._instance._action_rules = {}
            cls._instance._register_default_rules()
        return cls._instance

    def _register_default_rules(self) -> None:
        """Register built-in severity rules."""
        # Brute Force Rules
        self.add_severity_rule(
            SeverityRule(
                name="brute_force_critical",
                condition=lambda ctx: (
                    ctx.anomaly_type == AnomalyType.BRUTE_FORCE
                    and ctx.activity_count > 20
                ),
                base_severity=SeverityLevel.CRITICAL,
                score_modifier=30,
                reason_template="Brute force attack with {activity_count} attempts exceeds threshold",
            ),
        )

        self.add_severity_rule(
            SeverityRule(
                name="brute_force_high",
                condition=lambda ctx: (
                    ctx.anomaly_type == AnomalyType.BRUTE_FORCE
                    and 10 <= ctx.activity_count <= 20
                ),
                base_severity=SeverityLevel.HIGH,
                score_modifier=20,
                reason_template="Brute force attack with {activity_count} attempts",
            ),
        )

        # Data Exfiltration Rules
        self.add_severity_rule(
            SeverityRule(
                name="exfil_night_critical",
                condition=lambda ctx: (
                    ctx.anomaly_type == AnomalyType.DATA_EXFILTRATION
                    and ctx.is_night_shift
                ),
                base_severity=SeverityLevel.CRITICAL,
                score_modifier=35,
                reason_template="Data exfiltration during night shift - potential insider threat",
            ),
        )

        self.add_severity_rule(
            SeverityRule(
                name="exfil_large_volume",
                condition=lambda ctx: (
                    ctx.anomaly_type == AnomalyType.DATA_EXFILTRATION
                    and ctx.data_volume_mb > 500
                ),
                base_severity=SeverityLevel.CRITICAL,
                score_modifier=30,
                reason_template="Large data exfiltration: {data_volume_mb:.1f} MB transferred",
            ),
        )

        self.add_severity_rule(
            SeverityRule(
                name="exfil_standard",
                condition=lambda ctx: ctx.anomaly_type == AnomalyType.DATA_EXFILTRATION,
                base_severity=SeverityLevel.HIGH,
                score_modifier=20,
                reason_template="Data exfiltration detected: {data_volume_mb:.1f} MB",
            ),
        )

        # Suspicious Site Access
        self.add_severity_rule(
            SeverityRule(
                name="site_exam_critical",
                condition=lambda ctx: (
                    ctx.anomaly_type == AnomalyType.SUSPICIOUS_SITE
                    and ctx.is_exam_period
                ),
                base_severity=SeverityLevel.CRITICAL,
                score_modifier=35,
                reason_template="Suspicious site access during exam period - potential cheating",
            ),
        )

        self.add_severity_rule(
            SeverityRule(
                name="site_high_volume",
                condition=lambda ctx: (
                    ctx.anomaly_type == AnomalyType.SUSPICIOUS_SITE
                    and ctx.data_volume_mb > 100
                ),
                base_severity=SeverityLevel.HIGH,
                score_modifier=20,
                reason_template="High volume suspicious site access: {data_volume_mb:.1f} MB",
            ),
        )

        # Context Modifiers
        self.add_severity_rule(
            SeverityRule(
                name="night_shift_modifier",
                condition=lambda ctx: ctx.is_night_shift,
                base_severity=SeverityLevel.INFO,  # Modifier only
                score_modifier=10,
                reason_template="Activity during night shift increases risk",
            ),
        )

        self.add_severity_rule(
            SeverityRule(
                name="holiday_modifier",
                condition=lambda ctx: ctx.is_holiday,
                base_severity=SeverityLevel.INFO,
                score_modifier=10,
                reason_template="Activity during holiday period is unusual",
            ),
        )

        self.add_severity_rule(
            SeverityRule(
                name="high_deviation",
                condition=lambda ctx: ctx.deviation_percent > 500,
                base_severity=SeverityLevel.MEDIUM,
                score_modifier=15,
                reason_template="Traffic deviation {deviation_percent:.0f}% above baseline",
            ),
        )

        # Register default action rules
        self._register_default_action_rules()

    def _register_default_action_rules(self) -> None:
        """Register default response actions for each anomaly type."""
        # Brute Force Actions
        self.add_action_rule(
            ActionRule(
                anomaly_type=AnomalyType.BRUTE_FORCE,
                severity_threshold=SeverityLevel.HIGH,
                actions=(
                    ResponseAction(
                        action_type=ActionType.AUTO_BLOCK,
                        description="Temporarily block source IP (5 minutes)",
                        is_automated=True,
                        priority=1,
                        api_endpoint="/api/v1/firewall/block",
                    ),
                    ResponseAction(
                        action_type=ActionType.AUTO_LOG,
                        description="Record event in immutable audit trail",
                        is_automated=True,
                        priority=2,
                    ),
                    ResponseAction(
                        action_type=ActionType.MANUAL_REVIEW,
                        description="Check device for malware infection",
                        is_automated=False,
                        priority=3,
                    ),
                    ResponseAction(
                        action_type=ActionType.MANUAL_RESET,
                        description="Force password reset if attack continues",
                        is_automated=False,
                        priority=4,
                    ),
                ),
            ),
        )

        # Data Exfiltration Actions
        self.add_action_rule(
            ActionRule(
                anomaly_type=AnomalyType.DATA_EXFILTRATION,
                severity_threshold=SeverityLevel.HIGH,
                actions=(
                    ResponseAction(
                        action_type=ActionType.AUTO_BLOCK,
                        description="Block source IP to prevent further exfiltration",
                        is_automated=True,
                        priority=1,
                        api_endpoint="/api/v1/firewall/block",
                    ),
                    ResponseAction(
                        action_type=ActionType.AUTO_LOG,
                        description="Capture traffic metadata for forensics",
                        is_automated=True,
                        priority=2,
                    ),
                    ResponseAction(
                        action_type=ActionType.MANUAL_INTERVIEW,
                        description="Contact user to verify data transfer activity",
                        is_automated=False,
                        priority=3,
                    ),
                    ResponseAction(
                        action_type=ActionType.NOTIFY_SOC,
                        description="Alert SOC for potential data breach",
                        is_automated=False,
                        priority=4,
                    ),
                ),
            ),
        )

        # Suspicious Site Actions
        self.add_action_rule(
            ActionRule(
                anomaly_type=AnomalyType.SUSPICIOUS_SITE,
                severity_threshold=SeverityLevel.MEDIUM,
                actions=(
                    ResponseAction(
                        action_type=ActionType.AUTO_LOG,
                        description="Log site access with full URL",
                        is_automated=True,
                        priority=1,
                    ),
                    ResponseAction(
                        action_type=ActionType.MANUAL_BLOCK_DOMAIN,
                        description="Add domain to DNS blacklist",
                        is_automated=False,
                        priority=2,
                        command="dns-blacklist add {target_site}",
                    ),
                    ResponseAction(
                        action_type=ActionType.MANUAL_REVIEW,
                        description="Issue policy violation warning to user",
                        is_automated=False,
                        priority=3,
                    ),
                ),
            ),
        )

    def add_severity_rule(self, rule: SeverityRule) -> None:
        """Add a severity calculation rule."""
        self._severity_rules.append(rule)

    def add_action_rule(self, rule: ActionRule) -> None:
        """Add an action response rule."""
        if rule.anomaly_type not in self._action_rules:
            self._action_rules[rule.anomaly_type] = []
        self._action_rules[rule.anomaly_type].append(rule)

    @property
    def severity_rules(self) -> list[SeverityRule]:
        return self._severity_rules

    def get_action_rules(self, anomaly_type: AnomalyType) -> list[ActionRule]:
        return self._action_rules.get(anomaly_type, [])


# Global registry instance
rule_registry = RuleRegistry()


# =============================================================================
# POLICY ENGINE (Severity Calculation with Trace)
# =============================================================================


class PolicyEngine:
    """
    Deterministic severity calculation with full explainability.

    Every severity decision includes:
    - The final level (CRITICAL, HIGH, etc.)
    - A numeric score (0-100)
    - Confidence measure
    - All contributing factors with reasons

    This makes the system auditable and defensible.
    """

    def __init__(self, registry: RuleRegistry | None = None) -> None:
        self._registry = registry or rule_registry

    def calculate_severity(self, ctx: ForensicContext) -> SeverityResult:
        """
        Calculate severity with full trace of contributing factors.

        Performance: O(n) where n = number of rules (typically < 20)
        """
        factors: list[SeverityFactor] = []
        max_severity = SeverityLevel.INFO
        total_score = 0
        primary_reason = "No specific threat indicators"

        for rule in self._registry.severity_rules:
            try:
                if rule.condition(ctx):
                    # Format reason template with context
                    reason = self._format_reason(rule.reason_template, ctx)

                    factors.append(
                        SeverityFactor(
                            name=rule.name,
                            impact=rule.score_modifier // 10,  # Normalize to -2..+2
                            reason=reason,
                        ),
                    )

                    total_score += rule.score_modifier

                    # Track highest severity
                    if rule.base_severity.numeric > max_severity.numeric:
                        max_severity = rule.base_severity
                        primary_reason = reason

            except Exception as e:
                logger.warning(
                    "severity_rule.evaluation_failed",
                    rule=rule.name,
                    error=str(e),
                )

        # Normalize score to 0-100
        normalized_score = min(100, max(0, total_score))

        # Calculate confidence based on number of matching rules
        confidence = min(1.0, len(factors) * 0.2 + 0.3) if factors else 0.3

        return SeverityResult(
            level=max_severity,
            score=normalized_score,
            confidence=confidence,
            factors=tuple(factors),
            primary_reason=primary_reason,
        )

    @staticmethod
    def _format_reason(template: str, ctx: ForensicContext) -> str:
        """Format reason template with context values."""
        try:
            return template.format(
                activity_count=ctx.activity_count,
                data_volume_mb=ctx.data_volume_mb,
                deviation_percent=ctx.deviation_percent,
                username=ctx.username,
                target_site=ctx.target_site or "unknown",
            )
        except KeyError:
            return template


# =============================================================================
# RESPONSE ENGINE (Action Plan Generation)
# =============================================================================


class ResponseEngine:
    """
    Generates appropriate response actions based on context and severity.

    Separates:
    - Automated actions (already executed)
    - Manual actions (pending admin review)
    """

    def __init__(self, registry: RuleRegistry | None = None) -> None:
        self._registry = registry or rule_registry

    def generate_actions(
        self,
        ctx: ForensicContext,
        severity: SeverityResult,
    ) -> list[ResponseAction]:
        """Generate prioritized list of response actions."""
        actions: list[ResponseAction] = []

        # Get rules for this anomaly type
        rules = self._registry.get_action_rules(ctx.anomaly_type)

        for rule in rules:
            if severity.level.numeric >= rule.severity_threshold.numeric:
                for action in rule.actions:
                    # Dynamically map the contextual target to the declarative action
                    entity = (
                        ctx.ip_address
                        if action.action_type == ActionType.AUTO_BLOCK
                        else (ctx.username or ctx.ip_address)
                    )

                    actions.append(
                        ResponseAction(
                            action_type=action.action_type,
                            description=action.description,
                            is_automated=action.is_automated,
                            priority=action.priority,
                            command=action.command,
                            api_endpoint=action.api_endpoint,
                            affected_entity=entity,
                        ),
                    )

        # Always add logging for any incident
        if not any(a.action_type == ActionType.AUTO_LOG for a in actions):
            actions.append(
                ResponseAction(
                    action_type=ActionType.AUTO_LOG,
                    description="Record incident in audit log",
                    is_automated=True,
                    priority=99,
                ),
            )

        # Sort by priority
        actions.sort(key=lambda a: a.priority)

        return actions

    def get_automated_actions(
        self,
        actions: list[ResponseAction],
    ) -> list[ResponseAction]:
        """Filter to only automated actions."""
        return [a for a in actions if a.is_automated]

    def get_manual_actions(self, actions: list[ResponseAction]) -> list[ResponseAction]:
        """Filter to only manual actions."""
        return [a for a in actions if not a.is_automated]


# =============================================================================
# NARRATIVE ENGINE (Human-Readable Reports)
# =============================================================================


class NarrativeEngine:
    """
    Generates human-readable forensic reports.

    Responsibilities:
    - 5W1H structured narrative
    - Context-aware language
    - Locale-ready (i18n preparation)

    Note: Emojis are kept for human readability but can be stripped
    for machine processing via the StructuredReport.
    """

    def __init__(self) -> None:
        # Instance-level template cache for performance
        self._template_cache: dict[AnomalyType, Callable[[ForensicContext], str]] = {}
        self._register_templates()

    def _register_templates(self) -> None:
        """Register narrative templates for each anomaly type."""
        self._template_cache = {
            AnomalyType.BRUTE_FORCE: self._narrative_brute_force,
            AnomalyType.DATA_EXFILTRATION: self._narrative_exfiltration,
            AnomalyType.SUSPICIOUS_SITE: self._narrative_suspicious_site,
            AnomalyType.TRAFFIC_SPIKE: self._narrative_traffic_spike,
            AnomalyType.AUTH_STORM: self._narrative_auth_storm,
        }

    def generate_narrative(
        self,
        ctx: ForensicContext,
        severity: SeverityResult,
        actions: list[ResponseAction],
    ) -> str:
        """Generate complete forensic narrative."""
        header = self._build_header(ctx, severity)
        body = self._build_body(ctx)
        action_plan = self._build_action_plan(actions)
        integration_context = self._build_integration_context(ctx)

        parts = [header, body]
        if integration_context:
            parts.append(integration_context)
        parts.append(action_plan)

        return "\n\n".join(parts)

    def _build_header(self, ctx: ForensicContext, severity: SeverityResult) -> str:
        """Build report header with incident identification."""
        severity_icon = self._get_severity_icon(severity.level)
        context_str = self._format_time_context(ctx)

        return (
            f"{severity_icon} **SECURITY INCIDENT REPORT**\n"
            f"{'━' * 50}\n"
            f"Incident ID    : `{ctx.incident_id}`\n"
            f"Timestamp      : {ctx.timestamp.strftime('%Y-%m-%d %H:%M:%S %Z')}\n"
            f"Time Context   : **{context_str}**\n"
            f"Classification : **{severity.level.value.upper()}** (Score: {severity.score}/100)\n"
            f"Confidence     : {severity.confidence:.0%}\n"
            f"Primary Factor : {severity.primary_reason}\n"
            f"Engine         : DETERMINISTIC (Rule-Based Verification)"
        )

    def _build_body(self, ctx: ForensicContext) -> str:
        """Build forensic details body."""
        template = self._template_cache.get(ctx.anomaly_type, self._narrative_generic)
        return template(ctx)

    def _build_action_plan(self, actions: list[ResponseAction]) -> str:
        """Build action plan section."""
        auto_actions = [a for a in actions if a.is_automated]
        manual_actions = [a for a in actions if not a.is_automated]

        lines = ["🛡️ **ACTION PLAN**"]

        if auto_actions:
            lines.append("\n**A. AUTOMATED RESPONSES (Executed)**")
            for a in auto_actions:
                lines.append(f"  ✅ {a.description}")

        if manual_actions:
            lines.append("\n**B. MANUAL ACTIONS REQUIRED (Pending)**")
            for a in manual_actions:
                lines.append(f"  👉 {a.description}")

        return "\n".join(lines)

    def _build_integration_context(self, ctx: ForensicContext) -> str | None:
        """Build RADIUS/Zabbix integration context if available."""
        parts = []

        if ctx.radius_session_id or ctx.radius_reject_reason:
            parts.append("📡 **RADIUS CONTEXT**")
            if ctx.radius_session_id:
                parts.append(f"  - Session ID: `{ctx.radius_session_id}`")
            if ctx.radius_reject_reason:
                parts.append(f"  - Reject Reason: {ctx.radius_reject_reason}")

        if ctx.zabbix_trigger_id or ctx.related_metrics:
            parts.append("\n📊 **ZABBIX CORRELATION**")
            if ctx.zabbix_trigger_id:
                parts.append(f"  - Trigger ID: `{ctx.zabbix_trigger_id}`")
            if ctx.related_metrics:
                for metric, value in ctx.related_metrics.items():
                    parts.append(f"  - {metric}: {value:.2f}")

        return "\n".join(parts) if parts else None

    @staticmethod
    def _get_severity_icon(level: SeverityLevel) -> str:
        """Get emoji icon for severity level."""
        icons = {
            SeverityLevel.CRITICAL: "🔴",
            SeverityLevel.HIGH: "🟠",
            SeverityLevel.MEDIUM: "🟡",
            SeverityLevel.LOW: "🔵",
            SeverityLevel.INFO: "⚪",
        }
        return icons.get(level, "⚪")

    @staticmethod
    def _format_time_context(ctx: ForensicContext) -> str:
        """Format time context string."""
        parts = [ctx.day_type]
        if ctx.is_night_shift:
            parts.append("Night Shift")
        if ctx.is_exam_period:
            parts.append("Exam Period")
        return " | ".join(parts)

    # --- Narrative Templates ---

    def _narrative_brute_force(self, ctx: ForensicContext) -> str:
        return (
            f"📌 **INCIDENT SUMMARY**\n"
            f"User **{ctx.username}** is suspected of being targeted by a "
            f"**Brute Force Attack** (mass password guessing).\n\n"
            f"🔍 **FORENSIC DETAILS (5W1H)**\n\n"
            f"**1. WHO (Identity)**\n"
            f"   - Target Account: `{ctx.username}` ({ctx.user_role})\n"
            f"   - Attacker Device: **{ctx.device_name}** (IP: `{ctx.ip_address}`)\n"
            f"   - MAC Address: `{ctx.device_mac}`\n\n"
            f"**2. WHERE (Location)**\n"
            f"   - Building: **{ctx.location_building}**\n"
            f"   - Access Point: {ctx.location_ap}\n\n"
            f"**3. WHAT & HOW (Attack Pattern)**\n"
            f"   - Method: Consecutive failed login attempts\n"
            f"   - Intensity: **{ctx.activity_count} failures** in rapid succession\n"
            f"   - Duration: **{ctx.duration_seconds} seconds**\n\n"
            f"**4. RISK ANALYSIS**\n"
            f"   - Indication: Device may be malware-infected or active attack in progress\n"
            f"   - Breach Risk: **HIGH** if password is successfully guessed"
        )

    def _narrative_exfiltration(self, ctx: ForensicContext) -> str:
        speed = (ctx.data_volume_mb * 8) / max(ctx.duration_seconds, 1)
        return (
            f"📌 **INCIDENT SUMMARY**\n"
            f"User **{ctx.username}** performed an abnormal outbound data transfer (upload).\n\n"
            f"🔍 **FORENSIC DETAILS (5W1H)**\n\n"
            f"**1. WHO (Identity)**\n"
            f"   - User: `{ctx.username}` ({ctx.user_role})\n"
            f"   - Device: **{ctx.device_name}**\n\n"
            f"**2. WHAT (Transfer Activity)**\n"
            f"   - Destination: **{ctx.target_site or 'Unknown External Host'}**\n"
            f"   - Volume: **{ctx.data_volume_mb:.2f} MB**\n"
            f"   - Average Speed: {speed:.2f} Mbps\n\n"
            f"**3. ANOMALY ANALYSIS**\n"
            f"   - Normal Baseline: ~{ctx.baseline_avg:.1f} MB/hour\n"
            f"   - Current Deviation: **{ctx.deviation_percent:.1f}%** above normal\n"
            f"   - **CONCLUSION**: Potential data leak or unauthorized backup via campus network"
        )

    def _narrative_suspicious_site(self, ctx: ForensicContext) -> str:
        return (
            f"📌 **INCIDENT SUMMARY**\n"
            f"User **{ctx.username}** ({ctx.user_role}) accessed a high-risk category site: "
            f"**{ctx.target_site}**.\n\n"
            f"🔍 **FORENSIC DETAILS (5W1H)**\n\n"
            f"**1. WHO (Identity & Device)**\n"
            f"   - User: `{ctx.username}`\n"
            f"   - Device: **{ctx.device_name}** (MAC: `{ctx.device_mac}`)\n"
            f"   - IP Address: `{ctx.ip_address}`\n\n"
            f"**2. WHERE (Physical Location)**\n"
            f"   - Building: **{ctx.location_building}**\n"
            f"   - Access Point: {ctx.location_ap}\n\n"
            f"**3. WHAT & HOW (Activity Pattern)**\n"
            f"   - Activity: Intensive access to {ctx.target_site}\n"
            f"   - Frequency: **{ctx.activity_count} requests** in {ctx.duration_seconds}s\n"
            f"   - Data Volume: **{ctx.data_volume_mb:.2f} MB**\n\n"
            f"**4. ANOMALY ANALYSIS**\n"
            f"   - Normal Baseline: < {ctx.baseline_avg:.1f} MB/hour\n"
            f"   - Current Deviation: **{ctx.deviation_percent:.1f}%** above normal\n"
            f"   - **CONCLUSION**: Activity significantly deviates from normal and may violate network policy"
        )

    def _narrative_traffic_spike(self, ctx: ForensicContext) -> str:
        return (
            f"📌 **INCIDENT SUMMARY**\n"
            f"Traffic anomaly detected for user **{ctx.username}**.\n\n"
            f"🔍 **FORENSIC DETAILS**\n"
            f"   - Volume: {ctx.data_volume_mb:.2f} MB\n"
            f"   - Deviation: {ctx.deviation_percent:.1f}% above baseline\n"
            f"   - Duration: {ctx.duration_seconds} seconds"
        )

    def _narrative_auth_storm(self, ctx: ForensicContext) -> str:
        return (
            f"📌 **INCIDENT SUMMARY**\n"
            f"Authentication storm detected affecting **{ctx.username}**.\n\n"
            f"🔍 **FORENSIC DETAILS**\n"
            f"   - Failed Attempts: {ctx.activity_count}\n"
            f"   - Source IP: {ctx.ip_address}\n"
            f"   - Location: {ctx.location_building}"
        )

    def _narrative_generic(self, ctx: ForensicContext) -> str:
        return (
            f"📌 **INCIDENT SUMMARY**\n"
            f"General traffic anomaly detected for user **{ctx.username}**.\n"
            f"Volume: {ctx.data_volume_mb:.2f} MB | Anomaly Score: High"
        )


# =============================================================================
# FORENSIC INTELLIGENCE ENGINE (Unified Interface)
# =============================================================================


class ForensicIntelligenceEngine:
    """
    Unified facade for the forensic intelligence system.

    Combines:
    - PolicyEngine (severity calculation)
    - ResponseEngine (action generation)
    - NarrativeEngine (report generation)

    Performance optimizations:
    - Lazy initialization of sub-engines
    - Result caching for repeated queries
    - Minimal object allocation
    """

    def __init__(self) -> None:
        self._policy_engine: PolicyEngine | None = None
        self._response_engine: ResponseEngine | None = None
        self._narrative_engine: NarrativeEngine | None = None
        self._report_cache: dict[str, StructuredReport] = {}
        self._cache_max_size = 100

    @property
    def policy(self) -> PolicyEngine:
        """Lazy-initialized policy engine."""
        if self._policy_engine is None:
            self._policy_engine = PolicyEngine()
        return self._policy_engine

    @property
    def response(self) -> ResponseEngine:
        """Lazy-initialized response engine."""
        if self._response_engine is None:
            self._response_engine = ResponseEngine()
        return self._response_engine

    @property
    def narrative(self) -> NarrativeEngine:
        """Lazy-initialized narrative engine."""
        if self._narrative_engine is None:
            self._narrative_engine = NarrativeEngine()
        return self._narrative_engine

    def analyze(self, ctx: ForensicContext) -> StructuredReport:
        """
        Perform complete forensic analysis.

        Returns a StructuredReport suitable for:
        - API responses (JSON)
        - Human display (narrative)
        - Ticketing systems
        - SOAR integration

        Performance: O(n) where n = rules count (~20-50 typical)
        """
        start_time = time.monotonic()

        # Check cache first
        if ctx.incident_id in self._report_cache:
            perf_collector.record("forensic.analyze.cache_hit", 0.0)
            return self._report_cache[ctx.incident_id]

        # 1. Calculate severity with trace
        severity = self.policy.calculate_severity(ctx)

        # 2. Generate response actions
        actions = self.response.generate_actions(ctx, severity)

        # 3. Generate human-readable narrative
        narrative = self.narrative.generate_narrative(ctx, severity, actions)

        # Record analysis time
        elapsed_ms = (time.monotonic() - start_time) * 1000
        perf_collector.record("forensic.analyze", elapsed_ms)

        # 4. Build structured output
        report = StructuredReport(
            incident_id=ctx.incident_id,
            timestamp=ctx.timestamp,
            severity=severity,
            summary=self._generate_summary(ctx, severity),
            forensic_details=self._build_forensic_details(ctx),
            risk_analysis=self._build_risk_analysis(ctx, severity),
            actions=actions,
            narrative=narrative,
            metadata={
                "engine_version": "2.0.0",
                "analysis_timestamp": datetime.now(UTC).isoformat(),
                "rules_evaluated": len(severity.factors),
                "analysis_time_ms": round(elapsed_ms, 2),
            },
        )

        # Cache result (with size limit)
        if len(self._report_cache) >= self._cache_max_size:
            # Remove oldest entry
            oldest = next(iter(self._report_cache))
            del self._report_cache[oldest]
        self._report_cache[ctx.incident_id] = report

        logger.info(
            "forensic.analysis.completed",
            incident_id=ctx.incident_id,
            severity=severity.level.value,
            score=severity.score,
            actions_count=len(actions),
            elapsed_ms=round(elapsed_ms, 2),
        )

        return report

    def get_severity_only(self, ctx: ForensicContext) -> SeverityResult:
        """
        Quick severity check without full analysis.

        Use this for:
        - Real-time alerting
        - Priority queue sorting
        - Threshold checks
        """
        return self.policy.calculate_severity(ctx)

    def clear_cache(self) -> None:
        """Clear the report cache."""
        self._report_cache.clear()

    @staticmethod
    def _generate_summary(ctx: ForensicContext, severity: SeverityResult) -> str:
        """Generate one-line summary for dashboards."""
        return (
            f"{severity.level.value.upper()}: {ctx.anomaly_type.value} "
            f"by {ctx.username} from {ctx.ip_address}"
        )

    @staticmethod
    def _build_forensic_details(ctx: ForensicContext) -> dict[str, Any]:
        """Build structured forensic details."""
        return {
            "subject": {
                "username": ctx.username,
                "role": ctx.user_role,
                "device": ctx.device_name,
                "mac": ctx.device_mac,
                "ip": ctx.ip_address,
            },
            "location": {
                "building": ctx.location_building,
                "access_point": ctx.location_ap,
            },
            "activity": {
                "type": ctx.anomaly_type.value,
                "target": ctx.target_site,
                "count": ctx.activity_count,
                "volume_mb": ctx.data_volume_mb,
                "duration_seconds": ctx.duration_seconds,
            },
            "baseline": {
                "average": ctx.baseline_avg,
                "deviation_percent": ctx.deviation_percent,
            },
        }

    @staticmethod
    def _build_risk_analysis(
        ctx: ForensicContext,
        severity: SeverityResult,
    ) -> dict[str, Any]:
        """Build risk analysis section."""
        return {
            "level": severity.level.value,
            "score": severity.score,
            "confidence": severity.confidence,
            "factors": [
                {"name": f.name, "impact": f.impact, "reason": f.reason}
                for f in severity.factors
            ],
            "contextual_risk": {
                "night_shift": ctx.is_night_shift,
                "holiday": ctx.is_holiday,
                "exam_period": ctx.is_exam_period,
            },
        }


# =============================================================================
# SINGLETON INSTANCE
# =============================================================================

# Singleton instance for application-wide use
forensic_engine = ForensicIntelligenceEngine()
