from datetime import datetime
"""
Policy Deployment Service - CNIAP.

Orchestrates deployment of PolicyRules to enforcement engines:
- Rust Engine: NetFlow filtering via RabbitMQ
- Go Engine: Device ACL push via RabbitMQ

Standards:
- NIST SP 800-207: Zero Trust enforcement
- OWASP ASVS V7.1: Audit logging
"""

from datetime import UTC
from typing import TYPE_CHECKING, Any

from pydantic import BaseModel
from sqlalchemy import select
from structlog import get_logger

from app.core.messaging import send_to_go_engine, send_to_rust_engine
from app.domains.policy.models.policy import PolicyEffect, PolicyMode, PolicyRule

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("service.policy.deployment")


# ==============================================================================
# Pydantic Models for Engine Messages
# ==============================================================================


class PolicyUpdateMessage(BaseModel):
    """Message format for Rust engine policy updates."""

    policy_version: int
    rules: list[dict[str, Any]]


class ACLUpdateJob(BaseModel):
    """Message format for Go engine ACL updates."""

    job_type: str = "acl_update"
    policies: list[dict[str, Any]]


# ==============================================================================
# Deployment Service
# ==============================================================================


class PolicyDeploymentService:
    """
    Orchestrates the deployment of Policy Rules to enforcement engines.

    Flow:
    1. Fetch all active policies from DB
    2. Build engine-specific payloads
    3. Publish to RabbitMQ queues
    4. Engines consume and apply rules
    """

    _policy_version: int = 0  # Incremented on each deploy

    async def deploy_all(self, session: AsyncSession) -> dict[str, Any]:
        """
        Fetch all active policies and push them to Rust & Go engines.

        Returns:
            Summary with deployment status and counts
        """
        # Fetch active policies
        stmt = (
            select(PolicyRule)
            .where(
                PolicyRule.is_active,
                not PolicyRule.is_deleted,
            )
            .order_by(PolicyRule.priority)
        )

        result = await session.execute(stmt)
        policies = result.scalars().all()

        # Filter to effective policies (respecting time windows)
        effective_policies = [p for p in policies if p.is_effective()]

        # Filter out DISABLED mode policies
        deployable_policies = [
            p
            for p in effective_policies
            if not hasattr(p, "mode") or p.mode != PolicyMode.DISABLED
        ]

        # Increment version
        PolicyDeploymentService._policy_version += 1
        version = PolicyDeploymentService._policy_version

        # 1. Build and publish to Rust Engine (NetFlow Filtering)
        rust_payload = self._build_rust_payload(deployable_policies, version)
        rust_message_id = await self._publish_to_rust(rust_payload)

        # 2. Build and publish to Go Engine (Device ACLs)
        go_payload = self._build_go_payload(deployable_policies)
        go_message_id = await self._publish_to_go(go_payload)

        # 3. Save Deployment History
        

        from app.domains.policy.services.history_service import (
            DeploymentSnapshot,
            DeploymentStatus,
            get_history_storage,
        )

        snapshot = DeploymentSnapshot(
            version=version,
            timestamp=datetime.now(UTC),
            deployed_by="system",  # In a real app, pass user context
            policies=[
                {
                    "id": p.id,
                    "name": p.name,
                    "conditions": p.conditions,
                    "effect": p.effect.value,
                    "priority": p.priority,
                    "is_active": p.is_active,
                    "mode": p.mode.value if hasattr(p, "mode") else "enforce",
                }
                for p in deployable_policies
            ],
            targets=["rust_engine", "go_engine"],
            status=DeploymentStatus.SUCCESS,
        )
        get_history_storage().add(snapshot)

        logger.info(
            "policy.deployment.success",
            count=len(deployable_policies),
            version=version,
            rust_message_id=rust_message_id,
            go_message_id=go_message_id,
        )

        return {
            "status": "success",
            "policy_version": version,
            "deployed_count": len(deployable_policies),
            "targets": ["rust_engine", "go_engine"],
            "summary": {
                "total_rules": len(deployable_policies),
                "enforce_rules": len(
                    [
                        p
                        for p in deployable_policies
                        if not hasattr(p, "mode") or p.mode == PolicyMode.ENFORCE
                    ],
                ),
                "shadow_rules": len(
                    [
                        p
                        for p in deployable_policies
                        if hasattr(p, "mode") and p.mode == PolicyMode.SHADOW
                    ],
                ),
            },
            "rust_engine": {
                "message_id": rust_message_id,
                "rules": rust_payload.rules,
            },
            "go_engine": {
                "message_id": go_message_id,
                "policies_count": len(go_payload.policies),
            },
        }

    def _build_rust_payload(
        self,
        policies: list[PolicyRule],
        version: int,
    ) -> PolicyUpdateMessage:
        """
        Convert policies to Rust-compatible JSON structure.

        Focus on: src_ip, dst_ip, dst_port, protocol conditions.
        """
        rules = []
        for p in policies:
            mode = p.mode.value if hasattr(p, "mode") else "enforce"
            rule_def = {
                "id": p.id,
                "name": p.name,
                "priority": p.priority,
                "action": (
                    "deny"
                    if p.effect in [PolicyEffect.DENY, PolicyEffect.DROP]
                    else "allow"
                ),
                "mode": mode,
                "conditions": self._flatten_conditions(p.conditions),
            }
            rules.append(rule_def)

        return PolicyUpdateMessage(policy_version=version, rules=rules)

    def _build_go_payload(self, policies: list[PolicyRule]) -> ACLUpdateJob:
        """
        Convert policies to Go-compatible structure for Device Config Push.
        """
        return ACLUpdateJob(
            policies=[
                {
                    "id": p.id,
                    "name": p.name,
                    "conditions": p.conditions,
                    "action": p.effect.value,
                }
                for p in policies
            ],
        )

    def _flatten_conditions(self, conditions: dict) -> list[dict]:
        """Flatten nested conditions for Rust engine consumption."""
        result = []
        rules = conditions.get("rules", [])
        for rule in rules:
            if "field" in rule:
                result.append(
                    {
                        "field": rule.get("field"),
                        "op": rule.get("op"),
                        "value": str(rule.get("value", "")),
                    },
                )
        return result

    async def _publish_to_rust(self, payload: PolicyUpdateMessage) -> str:
        """Publish policy update to Rust engine via RabbitMQ."""
        try:
            message_id = await send_to_rust_engine(
                queue="rust.policy.update",
                message=payload,
            )
            logger.info(
                "policy.publish.rust.success",
                message_id=message_id,
                rule_count=len(payload.rules),
            )
            return message_id
        except Exception as e:
            logger.exception("policy.publish.rust.failed", error=str(e))
            return f"error: {e}"

    async def _publish_to_go(self, payload: ACLUpdateJob) -> str:
        """Publish ACL update to Go engine via RabbitMQ."""
        try:
            message_id = await send_to_go_engine(
                queue="go.acl.update",
                message=payload,
            )
            logger.info(
                "policy.publish.go.success",
                message_id=message_id,
                policy_count=len(payload.policies),
            )
            return message_id
        except Exception as e:
            logger.exception("policy.publish.go.failed", error=str(e))
            return f"error: {e}"


deployment_service = PolicyDeploymentService()
