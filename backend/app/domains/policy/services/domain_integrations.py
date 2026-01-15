"""
Cross-Domain Policy Integration.

Connects Policy Engine with other CNIAP domains:
1. Observability → Alert-based policy triggers
2. Analytics → ML Risk score injection
3. Topology → Device-aware policy targeting
4. IPAM → IP/Subnet context enrichment

Zero Trust Principle: Continuous context evaluation.
"""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select
from structlog import get_logger

if TYPE_CHECKING:
    pass

logger = get_logger("policy.domain_integration")


class ObservabilityIntegration:
    """
    Integration with Observability domain.

    Use cases:
    - Trigger policy based on Zabbix/Prometheus alerts
    - Auto-quarantine devices on security alerts
    """

    async def on_alert_triggered(
        self,
        session: AsyncSession,
        alert_data: dict[str, Any],
    ) -> dict[str, Any]:
        """
        Handle incoming alert and apply relevant policy action.

        Args:
            session: Database session
            alert_data: Alert payload from Observability domain

        Returns:
            Action taken result
        """

        alert_type = alert_data.get("type")
        severity = alert_data.get("severity", "info")
        source_ip = alert_data.get("source_ip")

        logger.info(
            "policy.observability.alert_received",
            alert_type=alert_type,
            severity=severity,
            source_ip=source_ip,
        )

        # Define alert-to-policy mapping
        if severity in ("critical", "high") and source_ip:
            # Find quarantine policy
            from app.domains.policy.models.policy import PolicyRule

            stmt = select(PolicyRule).where(
                PolicyRule.name.ilike("%quarantine%"),
                PolicyRule.is_active,
            )
            result = await session.execute(stmt)
            policy = result.scalars().first()

            if policy:
                logger.info(
                    "policy.observability.auto_quarantine",
                    source_ip=source_ip,
                    policy_id=policy.id,
                )
                return {
                    "action": "quarantine_triggered",
                    "policy_id": policy.id,
                    "source_ip": source_ip,
                }

        return {"action": "none", "reason": "No matching policy trigger"}


class AnalyticsIntegration:
    """
    Integration with Analytics domain.

    Use cases:
    - Inject ML risk score into policy context
    - Use traffic patterns to adjust policies
    """

    async def enrich_context_with_ml(
        self,
        session: AsyncSession,
        context: dict[str, Any],
        username: str | None = None,
        device_mac: str | None = None,
    ) -> dict[str, Any]:
        """
        Enrich policy context with ML-derived risk scores.

        Args:
            session: Database session
            context: Current policy evaluation context
            username: Optional username for user-based risk
            device_mac: Optional MAC for device-based risk

        Returns:
            Enriched context
        """
        try:
            from app.domains.analytics.ml.anomaly import AnomalyDetector

            detector = AnomalyDetector()

            if username:
                user_risk = await detector.get_user_risk_score(session, username)
                context["ML-User-Risk"] = user_risk
                context["ML-Risk-Level"] = self._risk_to_level(user_risk)

            if device_mac:
                device_risk = await detector.get_device_risk_score(session, device_mac)
                context["ML-Device-Risk"] = device_risk

            logger.debug(
                "policy.analytics.context_enriched",
                username=username,
                device_mac=device_mac,
                ml_risk_added=True,
            )

        except ImportError:
            logger.warning("policy.analytics.ml_not_available")
        except Exception as e:
            logger.warning(
                "policy.analytics.ml_error",
                error=str(e),
            )

        return context

    def _risk_to_level(self, score: float) -> str:
        """Convert numeric risk score to level."""
        if score >= 0.8:
            return "critical"
        elif score >= 0.6:
            return "high"
        elif score >= 0.4:
            return "medium"
        elif score >= 0.2:
            return "low"
        return "minimal"


class TopologyIntegration:
    """
    Integration with Topology domain.

    Use cases:
    - Auto-discover devices and apply default policies
    - Use device role/location for policy targeting
    """

    async def on_device_discovered(
        self,
        session: AsyncSession,
        device_data: dict[str, Any],
    ) -> dict[str, Any]:
        """
        Handle new device discovery and apply initial policies.

        Args:
            session: Database session
            device_data: Discovered device info

        Returns:
            Applied policies result
        """
        from app.domains.policy.models.policy import PolicyScope
        from app.domains.policy.services.policy_service import policy_service

        device_type = device_data.get("device_type")
        vendor = device_data.get("vendor")
        ip_address = device_data.get("ip_address")

        logger.info(
            "policy.topology.device_discovered",
            device_type=device_type,
            vendor=vendor,
            ip_address=ip_address,
        )

        # Build context for policy evaluation
        context = {
            "Device-Type": device_type,
            "Device-Vendor": vendor,
            "NAS-IP-Address": ip_address,
            "Is-New-Device": True,
        }

        # Evaluate against onboarding policies
        result = await policy_service.evaluate(
            session=session,
            context=context,
            scope=PolicyScope.AUTHORIZATION,
        )

        return {
            "device_ip": ip_address,
            "policy_result": result.get("decision"),
            "matched_rule": result.get("matched_rule"),
        }

    async def get_devices_by_policy_scope(
        self,
        session: AsyncSession,
        vendor_filter: str | None = None,
        location_filter: str | None = None,
    ) -> list[dict[str, Any]]:
        """
        Get devices that match policy targeting criteria.

        Args:
            session: Database session
            vendor_filter: Filter by vendor
            location_filter: Filter by location

        Returns:
            List of matching device summaries
        """
        from app.domains.radius.models import Nas as NAS

        stmt = select(NAS).where(NAS.is_active)

        if vendor_filter:
            stmt = stmt.where(NAS.vendor == vendor_filter)

        if location_filter:
            stmt = stmt.where(NAS.location.ilike(f"%{location_filter}%"))

        result = await session.execute(stmt)
        devices = result.scalars().all()

        return [
            {
                "id": d.id,
                "name": d.shortname,
                "ip": d.nasname,
                "vendor": d.vendor.value if d.vendor else "unknown",
                "location": d.location,
            }
            for d in devices
        ]


class IPAMIntegration:
    """
    Integration with IPAM domain.

    Use cases:
    - Enrich policy context with subnet info
    - Validate IP ranges in policy conditions
    """

    async def enrich_context_with_ipam(
        self,
        session: AsyncSession,
        context: dict[str, Any],
        ip_address: str | None = None,
    ) -> dict[str, Any]:
        """
        Enrich policy context with IPAM data.

        Args:
            session: Database session
            context: Current policy evaluation context
            ip_address: IP to lookup

        Returns:
            Enriched context
        """
        if not ip_address:
            return context

        try:
            from app.domains.ipam.services.ipam_service import ipam_service

            subnet_info = await ipam_service.find_subnet_for_ip(session, ip_address)

            if subnet_info:
                context["IPAM-Subnet"] = subnet_info.get("cidr")
                context["IPAM-Subnet-Name"] = subnet_info.get("name")
                context["IPAM-VLAN"] = subnet_info.get("vlan_id")
                context["IPAM-Tags"] = subnet_info.get("tags", [])

            logger.debug(
                "policy.ipam.context_enriched",
                ip_address=ip_address,
                subnet=subnet_info.get("cidr") if subnet_info else None,
            )

        except ImportError:
            logger.debug("policy.ipam.service_not_available")
        except Exception as e:
            logger.warning("policy.ipam.lookup_error", error=str(e))

        return context


# Singleton instances
observability_integration = ObservabilityIntegration()
analytics_integration = AnalyticsIntegration()
topology_integration = TopologyIntegration()
ipam_integration = IPAMIntegration()
