"""
Centralized Scoring Service.

[ANALYTICS] Calculates:
- Security Risk Score (OWASP inspired)
- Network Health Score (Uptime, Latency, Saturation)
- UX Score (Success Rate, Latency, Bandwidth)
"""


from dataclasses import dataclass

from structlog import get_logger

logger = get_logger("analytics.scoring")


@dataclass
class ScoreResult:
    score: float  # 0.0 to 100.0
    grade: str  # A, B, C, D, F
    details: dict


class ScoringService:
    """
    Service for calculating composite network scores.
    """

    def _get_grade(self, score: float) -> str:
        if score >= 90:
            return "A"
        if score >= 80:
            return "B"
        if score >= 70:
            return "C"
        if score >= 60:
            return "D"
        return "F"

    def calculate_risk_score(
        self,
        spoofing_events: int,
        rogue_devices: int,
        auth_failures_avg: float,
    ) -> ScoreResult:
        """
        Calculate Security Risk Score.
        Higher score = Safer (Inverse risk).
        """
        # Base score 100
        score = 100.0

        # Deductions
        score -= spoofing_events * 15  # High penalty
        score -= rogue_devices * 10  # Medium penalty
        score -= max(0, auth_failures_avg - 5) * 2  # Threshold 5 failures/user

        score = max(0.0, min(100.0, score))

        return ScoreResult(
            score=score,
            grade=self._get_grade(score),
            details={
                "spoofing_penalty": spoofing_events * 15,
                "rogue_penalty": rogue_devices * 10,
                "auth_failure_penalty": float(max(0, auth_failures_avg - 5) * 2),
            },
        )

    def calculate_health_score(
        self,
        uptime_percent: float,
        avg_latency_ms: float,
        packet_loss_percent: float,
    ) -> ScoreResult:
        """
        Calculate Infrastructure Health Score.
        """
        # Weighted Components
        # Uptime (50%), Latency (30%), Loss (20%)

        # Uptime Score
        s_uptime = 100.0 if uptime_percent >= 99.9 else (uptime_percent / 99.9) * 100

        # Latency Score (Target < 20ms)
        s_latency = max(0, 100 - max(0, avg_latency_ms - 20))

        # Packet Loss Score (Target 0%)
        s_loss = max(0, 100 - (packet_loss_percent * 20))  # 5% loss = 0 score

        final_score = (s_uptime * 0.5) + (s_latency * 0.3) + (s_loss * 0.2)

        return ScoreResult(
            score=round(final_score, 2),
            grade=self._get_grade(final_score),
            details={
                "uptime_component": round(s_uptime, 2),
                "latency_component": round(s_latency, 2),
                "loss_component": round(s_loss, 2),
            },
        )

    def calculate_ux_score(
        self,
        auth_success_rate: float,
        avg_throughput_mbps: float,
        avg_association_time_ms: float,
    ) -> ScoreResult:
        """
        Calculate User Experience Score.
        """
        # Auth Success (40%), Throughput (30%), Assoc Time (30%)

        s_auth = auth_success_rate

        # Throughput target > 10Mbps
        s_speed = min(100, (avg_throughput_mbps / 10.0) * 100)

        # Assoc Time target < 1000ms
        s_assoc = max(0, 100 - (max(0, avg_association_time_ms - 1000) / 50))

        final_score = (s_auth * 0.4) + (s_speed * 0.3) + (s_assoc * 0.3)

        return ScoreResult(
            score=round(final_score, 2),
            grade=self._get_grade(final_score),
            details={
                "auth_component": round(s_auth, 2),
                "speed_component": round(s_speed, 2),
                "assoc_time_component": round(s_assoc, 2),
            },
        )


scoring_service = ScoringService()
