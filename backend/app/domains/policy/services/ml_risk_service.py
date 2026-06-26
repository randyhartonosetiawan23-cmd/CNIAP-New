"""ML Risk Scoring Service - CNIAP Enterprise v0.9.

Machine learning-based anomaly detection for Zero Trust policy evaluation.
Uses rule-based heuristics with optional ML model upgrade path.

Standards:
- NIST SP 800-207 (Zero Trust)
- OWASP ASVS V4.1 (Access Control)
"""

from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from enum import StrEnum
from typing import Any

from structlog import get_logger

logger = get_logger("service.ml_risk")


# ==============================================================================
# RISK LEVELS
# ==============================================================================


class RiskLevel(StrEnum):
    """Risk level classification."""

    LOW = "low"  # Normal behavior, score 0.0 - 0.3
    MEDIUM = "medium"  # Slightly unusual, score 0.3 - 0.6
    HIGH = "high"  # Suspicious behavior, score 0.6 - 0.8
    CRITICAL = "critical"  # Highly anomalous, score 0.8 - 1.0


@dataclass
class RiskAssessment:
    """Risk assessment result."""

    score: float  # 0.0 - 1.0
    level: RiskLevel
    factors: list[str] = field(default_factory=list)
    recommendations: list[str] = field(default_factory=list)
    details: dict[str, Any] = field(default_factory=dict)


# ==============================================================================
# RISK FACTORS (Heuristic Weights)
# ==============================================================================

# Each factor contributes to the overall risk score
RISK_WEIGHTS = {
    # Time-based anomalies
    "unusual_hour": 0.15,  # Login at 2-5 AM
    "weekend_login": 0.05,  # Weekend access
    "holiday_login": 0.05,  # Holiday access
    # Location anomalies
    "geo_travel_impossible": 0.40,  # Impossible travel (e.g., ID ??? US in 1 hour)
    "geo_foreign_country": 0.20,  # Login from foreign country
    "vpn_detected": 0.25,  # VPN/Proxy usage
    # Device anomalies
    "new_device": 0.10,  # First time using this device
    "device_changed_rapidly": 0.30,  # Multiple devices in short time
    "iot_device": 0.15,  # IoT device access (unusual)
    # Behavior anomalies
    "high_session_count": 0.20,  # Too many concurrent sessions
    "failed_logins_recent": 0.35,  # Recent failed login attempts
    "unusual_nas": 0.15,  # Connecting from unusual NAS/AP
    # Account flags
    "account_recently_created": 0.10,  # New account
    "password_age_old": 0.10,  # Password not changed in 90+ days
}


# ==============================================================================
# ML RISK SERVICE
# ==============================================================================


class MLRiskService:
    """Machine learning risk scoring service.

    Uses rule-based heuristics for initial deployment.
    Can be upgraded to actual ML model (scikit-learn, tensorflow) later.
    """

    def __init__(self) -> None:
        self._model_loaded = False
        self._model = None
        # Cache for user behavior baselines
        self._user_baselines: dict[str, dict] = {}

    async def calculate_risk(
        self,
        context: dict[str, Any],
        user_history: dict[str, Any] | None = None,
    ) -> RiskAssessment:
        """Calculate risk score for a given context.

        Args:
            context: RADIUS/Policy context with user info
            user_history: Optional historical data for the user

        Returns:
            RiskAssessment with score, level, and factors

        """
        factors: list[str] = []
        total_score = 0.0

        username = context.get("User-Name", "")

        # --- Time-based analysis ---
        total_score += self._analyze_time(context, factors)

        # --- Location analysis ---
        total_score += self._analyze_location(context, user_history, factors)

        # --- Device analysis ---
        total_score += self._analyze_device(context, user_history, factors)

        # --- Behavior analysis ---
        total_score += self._analyze_behavior(context, user_history, factors)

        # --- Account analysis ---
        total_score += self._analyze_account(context, factors)

        # Clamp score to 0.0 - 1.0
        final_score = min(max(total_score, 0.0), 1.0)

        # Determine risk level
        level = self._score_to_level(final_score)

        # Generate recommendations
        recommendations = self._generate_recommendations(level, factors)

        logger.debug(
            "ml_risk.calculated",
            username=username,
            score=round(final_score, 3),
            level=level.value,
            factor_count=len(factors),
        )

        return RiskAssessment(
            score=final_score,
            level=level,
            factors=factors,
            recommendations=recommendations,
            details={
                "username": username,
                "timestamp": datetime.now(UTC).isoformat(),
            },
        )

    def _analyze_time(
        self,
        context: dict[str, Any],
        factors: list[str],
    ) -> float:
        """Analyze time-based risk factors."""
        score = 0.0
        now = datetime.now(UTC)
        hour = now.hour
        weekday = now.weekday()  # 0=Monday, 6=Sunday

        # Unusual hour (2 AM - 5 AM)
        if 2 <= hour <= 5:
            score += RISK_WEIGHTS["unusual_hour"]
            factors.append("Login during unusual hours (2-5 AM)")

        # Weekend login
        if weekday >= 5:  # Saturday or Sunday
            score += RISK_WEIGHTS["weekend_login"]
            factors.append("Weekend login")

        # Holiday check (from context if injected)
        if context.get("Time-Is-Holiday") == "true":
            score += RISK_WEIGHTS["holiday_login"]
            factors.append("Login during holiday")

        return score

    def _analyze_location(
        self,
        context: dict[str, Any],
        user_history: dict[str, Any] | None,
        factors: list[str],
    ) -> float:
        """Analyze location-based risk factors."""
        score = 0.0

        # VPN/Proxy detection
        if context.get("Geo-Is-VPN") == "true":
            score += RISK_WEIGHTS["vpn_detected"]
            factors.append("VPN/Proxy detected")

        # Foreign country
        country = context.get("Geo-Country", "")
        if country and country not in ["ID", "PRIVATE", "UNKNOWN"]:
            score += RISK_WEIGHTS["geo_foreign_country"]
            factors.append(f"Foreign country login ({country})")

        # Impossible travel detection
        if user_history:
            last_country = user_history.get("last_country")
            last_login_time = user_history.get("last_login_time")

            if last_country and last_login_time and country:
                # Check if travel is impossible (different country within 2 hours)
                if isinstance(last_login_time, str):
                    try:
                        last_time = datetime.fromisoformat(last_login_time)
                        time_diff = datetime.now(UTC) - last_time

                        if time_diff < timedelta(hours=2) and last_country != country:
                            score += RISK_WEIGHTS["geo_travel_impossible"]
                            factors.append(
                                f"Impossible travel: {last_country} ??? {country} "
                                f"in {time_diff.total_seconds() / 60:.0f} minutes",
                            )
                    except ValueError:
                        pass

        return score

    def _analyze_device(
        self,
        context: dict[str, Any],
        user_history: dict[str, Any] | None,
        factors: list[str],
    ) -> float:
        """Analyze device-based risk factors."""
        score = 0.0

        device_type = context.get("Device-Type", "unknown")
        calling_station = context.get("Calling-Station-Id", "")

        # IoT device access (unusual for user accounts)
        if device_type == "iot":
            score += RISK_WEIGHTS["iot_device"]
            factors.append("Access from IoT device")

        # Check for new device
        if user_history:
            known_devices = user_history.get("known_devices", [])
            if calling_station and calling_station not in known_devices:
                score += RISK_WEIGHTS["new_device"]
                factors.append("First-time device usage")

            # Device changed rapidly
            last_device = user_history.get("last_device")
            last_device_time = user_history.get("last_device_change_time")

            if last_device and last_device != calling_station and last_device_time:
                try:
                    if isinstance(last_device_time, str):
                        last_time = datetime.fromisoformat(last_device_time)
                        time_diff = datetime.now(UTC) - last_time

                        if time_diff < timedelta(hours=1):
                            score += RISK_WEIGHTS["device_changed_rapidly"]
                            factors.append("Multiple device changes within 1 hour")
                except ValueError:
                    pass

        return score

    def _analyze_behavior(
        self,
        context: dict[str, Any],
        user_history: dict[str, Any] | None,
        factors: list[str],
    ) -> float:
        """Analyze behavioral risk factors."""
        score = 0.0

        if user_history:
            # High concurrent session count
            active_sessions = user_history.get("active_session_count", 0)
            if active_sessions > 5:
                score += RISK_WEIGHTS["high_session_count"]
                factors.append(f"High concurrent sessions ({active_sessions})")

            # Recent failed logins
            failed_logins_24h = user_history.get("failed_logins_24h", 0)
            if failed_logins_24h >= 3:
                score += RISK_WEIGHTS["failed_logins_recent"]
                factors.append(f"Recent failed login attempts ({failed_logins_24h})")

            # Unusual NAS/AP
            usual_nas_list = user_history.get("usual_nas", [])
            current_nas = context.get("NAS-IP-Address", "")
            if usual_nas_list and current_nas and current_nas not in usual_nas_list:
                score += RISK_WEIGHTS["unusual_nas"]
                factors.append(f"Connection from unusual NAS ({current_nas})")

        return score

    def _analyze_account(
        self,
        context: dict[str, Any],
        factors: list[str],
    ) -> float:
        """Analyze account-based risk factors."""
        score = 0.0

        # Account age (if available in context)
        account_created = context.get("Account-Created-At")
        if account_created:
            try:
                if isinstance(account_created, str):
                    created_time = datetime.fromisoformat(account_created)
                    account_age = datetime.now(UTC) - created_time

                    if account_age < timedelta(days=7):
                        score += RISK_WEIGHTS["account_recently_created"]
                        factors.append("Newly created account (< 7 days)")
            except ValueError:
                pass

        # Password age (if available)
        password_changed = context.get("Password-Last-Changed")
        if password_changed:
            try:
                if isinstance(password_changed, str):
                    changed_time = datetime.fromisoformat(password_changed)
                    password_age = datetime.now(UTC) - changed_time

                    if password_age > timedelta(days=90):
                        score += RISK_WEIGHTS["password_age_old"]
                        factors.append("Password not changed in 90+ days")
            except ValueError:
                pass

        return score

    def _score_to_level(self, score: float) -> RiskLevel:
        """Convert numeric score to risk level."""
        if score >= 0.8:
            return RiskLevel.CRITICAL
        if score >= 0.6:
            return RiskLevel.HIGH
        if score >= 0.3:
            return RiskLevel.MEDIUM
        return RiskLevel.LOW

    def _generate_recommendations(
        self,
        level: RiskLevel,
        factors: list[str],
    ) -> list[str]:
        """Generate security recommendations based on risk level."""
        recommendations = []

        if level == RiskLevel.CRITICAL:
            recommendations.append("REQUIRE: Multi-factor authentication")
            recommendations.append("ALERT: Notify security team immediately")
            recommendations.append("CONSIDER: Temporarily block access pending review")
        elif level == RiskLevel.HIGH:
            recommendations.append("REQUIRE: Additional verification")
            recommendations.append("MONITOR: Log all activities for this session")
            recommendations.append("LIMIT: Reduce session timeout")
        elif level == RiskLevel.MEDIUM:
            recommendations.append("MONITOR: Enhanced logging enabled")
            recommendations.append("SUGGEST: Enable MFA for better security")
        else:
            recommendations.append("NORMAL: Continue with standard monitoring")

        return recommendations


# Singleton instance
ml_risk_service = MLRiskService()


# ==============================================================================
# HELPER FUNCTIONS (for policy integration)
# ==============================================================================


async def calculate_risk_score(context: dict[str, Any]) -> float:
    """Calculate risk score for policy matching."""
    result = await ml_risk_service.calculate_risk(context)
    return result.score


async def get_risk_level(context: dict[str, Any]) -> str:
    """Get risk level for policy matching."""
    result = await ml_risk_service.calculate_risk(context)
    return result.level.value


async def inject_risk_context(context: dict[str, Any]) -> dict[str, Any]:
    """Inject ML risk data into policy context.

    Adds:
    - ML-Risk-Score: float 0.0 - 1.0
    - ML-Risk-Level: low | medium | high | critical
    - ML-Risk-Factors: comma-separated list of factors
    """
    result = await ml_risk_service.calculate_risk(context)

    context["ML-Risk-Score"] = str(round(result.score, 3))
    context["ML-Risk-Level"] = result.level.value
    context["ML-Risk-Factors"] = ",".join(result.factors[:5])  # Limit to 5 factors

    return context
