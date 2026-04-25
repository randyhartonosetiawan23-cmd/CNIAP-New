"""
Policy-Automation Integration Bridge.

Connects Policy Engine with Automation Domain for:
1. Auto-deploy policy changes to network devices via Nornir
2. Trigger policies based on device discovery/topology changes
3. Link policy conditions to NAS/device attributes

Zero Trust Principle: Continuous verification with automated enforcement.

Standards:
- OWASP ASVS V7.1: Audit logging
- NIST SP 800-207: Zero Trust enforcement
"""

from typing import TYPE_CHECKING, Any

from sqlmodel import select
from structlog import get_logger

from app.common.schemas.messages_schema import PolicyRuleSpec, PolicyUpdateMessage
from app.core.messaging import send_to_rust_engine
from app.domains.automation.services.nornir_service import get_nornir_service
from app.domains.policy.models.policy import PolicyMode, PolicyRule
from app.domains.policy.services.vendor_templates import get_template
from app.domains.radius.models.radius_models import Nas as NAS

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession

logger = get_logger("policy.automation_bridge")


class PolicyAutomationBridge:
    """
    Bridge between Policy Engine and Automation Domain.

    Responsibilities:
    1. Deploy policy ACLs to devices via Nornir
    2. Receive topology changes and trigger re-evaluation
    3. Coordinate with Go/Rust engines via RabbitMQ
    """

    async def deploy_policy_to_device(
        self,
        session: AsyncSession,
        policy: PolicyRule,
        device: NAS,
        dry_run: bool = True,
    ) -> dict[str, Any]:
        """
        Deploy a single policy to a network device.

        Args:
            session: Database session
            policy: PolicyRule to deploy
            device: Target NAS device
            dry_run: If True, only validate without applying

        Returns:
            Deployment result with status and output
        """
        if policy.mode == PolicyMode.DISABLED:
            return {
                "success": False,
                "error": "Policy is disabled",
                "policy_id": policy.id,
            }

        # Get vendor-specific template
        try:
            template = get_template(
                device.type_.value if device.type_ else "cisco_ios",
            )
        except ValueError as e:
            logger.exception(
                "policy.automation.unsupported_vendor",
                policy_id=policy.id,
                device_id=device.id,
                vendor=device.type_,
                error=str(e),
            )
            return {
                "success": False,
                "error": f"Unsupported vendor: {device.type_}",
            }

        # Generate ACL commands
        commands = template.generate_acl(policy)
        config_text = "\n".join(commands)

        logger.info(
            "policy.automation.deploying",
            policy_id=policy.id,
            policy_name=policy.name,
            device_id=device.id,
            device_name=device.shortname,
            vendor=device.type_,
            command_count=len(commands),
            dry_run=dry_run,
        )

        try:
            # Use Nornir to push config
            nornir = await get_nornir_service(session)
            await nornir.initialize()

            result = await nornir.push_config(
                device_name=device.shortname,
                config=config_text,
                dry_run=dry_run,
            )

            success = result.get("status") == "success"

            logger.info(
                "policy.automation.deployed",
                policy_id=policy.id,
                device_id=device.id,
                success=success,
                dry_run=dry_run,
            )

            return {
                "success": success,
                "policy_id": policy.id,
                "device_id": device.id,
                "device_name": device.shortname,
                "commands_sent": len(commands),
                "output": result.get("output"),
                "diff": result.get("diff"),
                "dry_run": dry_run,
            }

        except Exception as e:
            logger.exception(
                "policy.automation.deploy_error",
                policy_id=policy.id,
                device_id=device.id,
                error=str(e),
            )
            return {
                "success": False,
                "error": str(e),
                "policy_id": policy.id,
                "device_id": device.id,
            }

    async def deploy_policy_bulk(
        self,
        session: AsyncSession,
        policy: PolicyRule,
        device_ids: list[int] | None = None,
        vendor_filter: str | None = None,
        dry_run: bool = True,
    ) -> dict[str, Any]:
        """
        Deploy policy to multiple devices.

        Args:
            session: Database session
            policy: PolicyRule to deploy
            device_ids: Optional list of specific device IDs
            vendor_filter: Optional filter by vendor type
            dry_run: If True, only validate without applying

        Returns:
            Aggregated results
        """
        # Build device query
        stmt = select(NAS).where(NAS.is_deleted.is_(False))

        if device_ids:
            stmt = stmt.where(NAS.id.in_(device_ids))

        if vendor_filter:
            stmt = stmt.where(NAS.type_ == vendor_filter)

        result = await session.execute(stmt)
        devices = result.scalars().all()

        if not devices:
            return {
                "success": False,
                "error": "No matching devices found",
                "deployed_count": 0,
            }

        logger.info(
            "policy.automation.bulk_deploy_start",
            policy_id=policy.id,
            device_count=len(devices),
            dry_run=dry_run,
        )

        results = []
        success_count = 0
        fail_count = 0

        for device in devices:
            deploy_result = await self.deploy_policy_to_device(
                session=session,
                policy=policy,
                device=device,
                dry_run=dry_run,
            )
            results.append(deploy_result)

            if deploy_result.get("success"):
                success_count += 1
            else:
                fail_count += 1

        return {
            "success": fail_count == 0,
            "policy_id": policy.id,
            "policy_name": policy.name,
            "total_devices": len(devices),
            "success_count": success_count,
            "fail_count": fail_count,
            "dry_run": dry_run,
            "results": results,
        }

    async def remove_policy_from_devices(
        self,
        session: AsyncSession,
        policy: PolicyRule,
        device_ids: list[int] | None = None,
    ) -> dict[str, Any]:
        """
        Remove a policy's ACL from devices.

        Args:
            session: Database session
            policy: PolicyRule to remove
            device_ids: Optional list of specific device IDs

        Returns:
            Removal results
        """
        stmt = select(NAS).where(NAS.is_deleted.is_(False))
        if device_ids:
            stmt = stmt.where(NAS.id.in_(device_ids))

        result = await session.execute(stmt)
        devices = result.scalars().all()

        results = []
        for device in devices:
            try:
                template = get_template(
                    device.type_.value if device.type_ else "cisco_ios",
                )
                acl_name = template.sanitize_acl_name(policy.name, policy.id)
                commands = template.generate_remove_acl(policy.id, acl_name)

                nornir = await get_nornir_service(session)
                await nornir.initialize()

                push_result = await nornir.push_config(
                    device_name=device.shortname,
                    config="\n".join(commands),
                    dry_run=False,
                )

                results.append(
                    {
                        "device_id": device.id,
                        "success": push_result.get("status") == "success",
                    },
                )
            except Exception as e:
                results.append(
                    {
                        "device_id": device.id,
                        "success": False,
                        "error": str(e),
                    },
                )

        return {
            "policy_id": policy.id,
            "removed_from": len(results),
            "results": results,
        }

    async def sync_all_policies(
        self,
        session: AsyncSession,
        dry_run: bool = True,
    ) -> dict[str, Any]:
        """
        Full sync: Deploy all active policies to all appropriate devices.

        Used for:
        - Initial setup
        - Recovery after device reboot
        - Scheduled reconciliation

        Args:
            session: Database session
            dry_run: If True, only validate

        Returns:
            Sync summary
        """
        # Fetch all active, enforced policies
        stmt = (
            select(PolicyRule)
            .where(
                PolicyRule.is_active,
                not PolicyRule.is_deleted,
                PolicyRule.mode == PolicyMode.ENFORCE,
            )
            .order_by(PolicyRule.priority)
        )

        result = await session.execute(stmt)
        policies = result.scalars().all()

        logger.info(
            "policy.automation.full_sync_start",
            policy_count=len(policies),
            dry_run=dry_run,
        )

        all_results = []
        for policy in policies:
            bulk_result = await self.deploy_policy_bulk(
                session=session,
                policy=policy,
                dry_run=dry_run,
            )
            all_results.append(bulk_result)

        return {
            "sync_type": "full",
            "policies_processed": len(policies),
            "dry_run": dry_run,
            "results": all_results,
        }

    async def notify_engines(
        self,
        policies: list[PolicyRule],
    ) -> None:
        """
        Notify Rust and Go engines of policy changes via RabbitMQ.

        Args:
            policies: List of policies to sync
        """
        # Prepare Rust engine payload (NetFlow filtering)
        current_version = max(p.version for p in policies) if policies else 1

        rules_specs = [
            PolicyRuleSpec(
                id=p.id,
                name=p.name,
                priority=p.priority,
                action=p.effect.value,
                mode=str(p.mode.value if hasattr(p, "mode") else "enforce"),
                conditions=self._flatten_conditions(p.conditions),
            )
            for p in policies
            if p.mode != PolicyMode.DISABLED
        ]

        message = PolicyUpdateMessage(
            policy_version=current_version,
            rules=rules_specs,
        )

        # Publish to Rust Engine
        await send_to_rust_engine(
            queue="rust.policy.update",
            message=message,
        )

        logger.info(
            "policy.automation.engines_notified",
            rust_rules=len(rules_specs),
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


# Singleton instance
policy_automation_bridge = PolicyAutomationBridge()
