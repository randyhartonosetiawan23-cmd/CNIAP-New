"""
Policy Service - Campus NMS vNext
Purpose: Zero Trust Policy Engine with dynamic condition evaluation

Standards:
- NIST SP 800-207 (Zero Trust)
- OPA-style policy evaluation
- OWASP ASVS V4.1 (Access Control)
"""

from __future__ import annotations

import ipaddress
import re
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select
from structlog import get_logger

from app.core.cache import cache
from app.domains.policy.models.policy import (
    ComparisonOp,
    LogicOperator,
    PolicyRule,
    PolicyScope,
)
from app.domains.policy.schemas.policy import PolicyRuleCreate, PolicyRuleUpdate
from app.domains.policy.services.rust_policy_service import rust_policy_service
from app.services.base import CRUDBase

logger = get_logger("service.policy")


class PolicyService(CRUDBase[PolicyRule, PolicyRuleCreate, PolicyRuleUpdate]):
    """
    Zero Trust Policy Engine.

    Features:
    - Dynamic condition evaluation (AND/OR logic)
    - Multiple comparison operators (eq, in, regex, ip_subnet, etc.)
    - Action execution (RADIUS attributes, webhooks, etc.)
    - Hit counting and telemetry
    """

    async def get_by_slug(self, session: AsyncSession, slug: str) -> PolicyRule | None:
        stmt = select(PolicyRule).where(PolicyRule.slug == slug)
        res = await session.execute(stmt)
        return res.scalars().first()

    async def get_active_rules(
        self,
        session: AsyncSession,
        scope: PolicyScope,
    ) -> list[PolicyRule]:
        """
        Get all active rules for a scope, ordered by priority.
        Used by evaluation engine at runtime.
        """
        stmt = (
            select(PolicyRule)
            .where(
                PolicyRule.scope == scope,
                PolicyRule.is_active.is_(True),
                PolicyRule.is_deleted.is_(False),
            )
            .order_by(PolicyRule.priority.asc())  # 1 = Highest Priority
        )
        res = await session.execute(stmt)
        return list(res.scalars().all())

    async def _trigger_rust_sync(self, session: AsyncSession) -> None:
        """
        [SYNC] Helper to fetch all active rules and push to Rust Engine.
        """
        try:
            # Fetch ALL active rules regardless of scope
            stmt = select(PolicyRule).where(
                PolicyRule.is_active == True,
                PolicyRule.is_deleted == False,
            )
            res = await session.execute(stmt)
            active_rules = res.scalars().all()

            # Serialize to dicts
            # We use jsonable_encoder or custom dict comprehension
            # Rust expects: id, priority, effect (action), conditions
            # We need to map 'effect' to 'action' for Rust if needed, or Rust handles 'effect'

            # NOTE: Rust struct uses 'action' field, but Python model uses 'effect' Enum.
            # We map 'effect' -> 'action' string.

            rules_payload = []
            from fastapi.encoders import jsonable_encoder

            for r in active_rules:
                r_dict = jsonable_encoder(r)
                # Map effect -> action for Rust compatibility
                if "effect" in r_dict:
                    r_dict["action"] = r_dict.pop("effect")
                rules_payload.append(r_dict)

            await rust_policy_service.sync_policies(rules_payload)

        except Exception:
            # Don't fail the transaction if sync fails, but log critical error
            logger.exception("policy.sync.failed")

    # ==========================================================================
    # CRUD OVERRIDES (With Sync Trigger)
    # ==========================================================================

    async def create(
        self,
        session: AsyncSession,
        *,
        obj_in: PolicyRuleCreate,
        created_by: str | None = None,
    ) -> PolicyRule:
        """Create rule + Sync Rust."""
        obj = await super().create(session, obj_in=obj_in, created_by=created_by)
        await self._trigger_rust_sync(session)
        return obj

    async def update(
        self,
        session: AsyncSession,
        *,
        db_obj: PolicyRule,
        obj_in: PolicyRuleUpdate | dict[str, Any],
        updated_by: str | None = None,
    ) -> PolicyRule:
        """Update rule + Sync Rust."""
        obj = await super().update(
            session, db_obj=db_obj, obj_in=obj_in, updated_by=updated_by
        )
        await self._trigger_rust_sync(session)
        return obj

    async def remove(
        self,
        session: AsyncSession,
        *,
        id: Any,
        hard_delete: bool = False,
        deleted_by: str | None = None,
    ) -> PolicyRule | None:
        """Remove rule + Sync Rust."""
        # Note: Base remove doesn't support deleted_by param in signature yet based on viewed file,
        # but the docstring mentioned it. We adhere to the viewed base signature:
        # async def remove(self, session: AsyncSession, *, id: Any, hard_delete: bool = False) -> ModelType | None:

        # However, to be safe and strictly typed, we follow the base signature.
        # If we want to support deleted_by, we need to update base or do a custom update here.
        # For now, we stick to base signature.
        obj = await super().remove(session, id=id, hard_delete=hard_delete)
        if obj:
            await self._trigger_rust_sync(session)
        return obj

    # ==========================================================================
    # POLICY EVALUATION ENGINE
    # ==========================================================================

    async def evaluate_context(
        self,
        session: AsyncSession,
        scope: PolicyScope,
        context: dict[str, Any],
    ) -> dict[str, Any]:
        """
        Evaluate policy rules against request context.

        Args:
            scope: Policy evaluation phase (Authorization, Accounting, etc.)
            context: Request attributes (User-Name, NAS-IP-Address, etc.)

        Returns:
            Decision result with:
            - decision: "permit" or "deny"
            - matched_rule: Rule that matched (if any)
            - actions: List of actions to execute
            - reason: Human-readable explanation
        """
        rules = await self.get_active_rules(session, scope)

        logger.info(
            "policy.evaluate.start",
            scope=scope.value,
            rule_count=len(rules),
            context_keys=list(context.keys()),
        )

        # 0. Check for Exam Mode Override (Highest Priority)
        # Context must have NAS-IP-Address
        nas_ip = context.get("NAS-IP-Address")

        # [ENHANCEMENT] Device Type Context Injection
        # Classify device based on MAC (Calling-Station-Id)
        from app.domains.policy.services.device_classifier import inject_device_context

        context = inject_device_context(context)

        # [ENHANCEMENT] GeoIP Context Injection
        # Add country, ASN, VPN detection based on IP
        from app.domains.policy.services.geoip_service import inject_geo_context

        context = inject_geo_context(context)

        # [ENHANCEMENT] ML Risk Score Injection
        # Calculate risk score based on behavior analysis
        from app.domains.policy.services.ml_risk_service import inject_risk_context

        context = await inject_risk_context(context)

        # [ENHANCEMENT] RADIUS User Context Injection
        # Add user domain, type, group, session count for user-aware policies
        from app.domains.policy.services.radius_context_service import (
            inject_radius_user_context,
        )

        context = await inject_radius_user_context(context, session)

        # [STANDARD] Time Context Injection (Centralized via TimeEngine)
        # Replaces ad-hoc Holiday/Cache logic with the unified Campus Clock.
        # Flow: PolicyService -> TimeEngine -> CalendarService -> DB
        try:
            from app.domains.academic.services.time_engine import TimeEngine

            # Initialize TimeEngine with current session
            time_engine = TimeEngine(session)
            time_ctx = time_engine.get_context()

            # Flatten TimeContext for OPA-style policy matching
            context["Time-Is-Working-Hours"] = str(time_ctx.is_working_hours).lower()
            context["Time-Is-Night-Shift"] = str(time_ctx.is_night_shift).lower()
            context["Time-Is-Weekend"] = str(time_ctx.is_weekend).lower()
            context["Time-Day-Type"] = time_ctx.day_type

            if time_ctx.active_event:
                context["Time-Event-Name"] = time_ctx.active_event.name
                context["Time-Event-Type"] = time_ctx.active_event.event_type.value
                context["Time-Is-Holiday"] = (
                    "true"
                    if time_ctx.active_event.event_type.value == "holiday"
                    else "false"
                )
            else:
                context["Time-Event-Name"] = "None"
                context["Time-Event-Type"] = "None"
                context["Time-Is-Holiday"] = "false"

        except Exception as e:
            logger.error("policy.context.time_engine_failed", error=str(e))
            # Graceful Degradation: Default to safe values
            context["Time-Is-Working-Hours"] = "true"
            context["Time-Is-Night-Shift"] = "false"
            context["Time-Is-Holiday"] = "false"

        if nas_ip:
            # Check Redis for active exam policy
            # Key: nas:{ip}:exam_policy
            # Use cache wrapper instead of direct redis_client import if possible
            # But kept compatible with existing code structure

            exam_policy_id = None
            if cache.redis:
                exam_policy_id = await cache.redis.get(f"nas:{nas_ip}:exam_policy")
                if exam_policy_id:
                    exam_policy_id = (
                        exam_policy_id.decode()
                        if isinstance(exam_policy_id, bytes)
                        else exam_policy_id
                    )

            if exam_policy_id:
                logger.info(
                    "policy.evaluate.exam_override",
                    nas_ip=nas_ip,
                    policy_id=exam_policy_id,
                )

                exam_stmt = select(PolicyRule).where(PolicyRule.id == exam_policy_id)
                res = await session.execute(exam_stmt)
                exam_rule = res.scalars().first()

                if exam_rule:
                    return {
                        "decision": exam_rule.effect.value,
                        "matched_rule": {
                            "id": exam_rule.id,
                            "name": f"[EXAM MODE] {exam_rule.name}",
                            "slug": exam_rule.slug,
                            "priority": -1,  # Super high priority
                        },
                        "actions": self._prepare_actions(exam_rule.actions, context),
                        "reason": "Exam Mode Active",
                    }

        # Default permit if no rules
        if not rules:
            return {
                "decision": "permit",
                "matched_rule": None,
                "actions": [],
                "reason": "No active rules for this scope",
            }

        # Evaluate rules in priority order
        for rule in rules:
            # Check time validity
            if not rule.is_currently_valid():
                continue

            # [SHADOW MODE] Skip disabled rules entirely
            from app.domains.policy.models.policy import PolicyMode

            if hasattr(rule, "mode") and rule.mode == PolicyMode.DISABLED:
                continue

            # Evaluate conditions
            match = self._evaluate_conditions(rule.conditions, context)

            if match:
                # Record hit
                rule.increment_hit_count()
                session.add(rule)

                # [SHADOW MODE] Log differently for shadow rules
                is_shadow = hasattr(rule, "mode") and rule.mode == PolicyMode.SHADOW

                if is_shadow:
                    logger.info(
                        "policy.rule.shadow_matched",
                        rule_id=rule.id,
                        rule_name=rule.name,
                        effect=rule.effect.value,
                        shadow_mode=True,
                        message="Rule matched but NOT enforced (Shadow Mode)",
                    )
                else:
                    logger.info(
                        "policy.rule.matched",
                        rule_id=rule.id,
                        rule_name=rule.name,
                        effect=rule.effect.value,
                    )

                # Commit hit count update
                await session.commit()

                # [SHADOW MODE] For shadow rules, log but don't apply effect
                if is_shadow:
                    # Continue to next rule - shadow rules don't stop evaluation
                    continue

                # Prepare actions
                actions = self._prepare_actions(rule.actions, context)

                return {
                    "decision": rule.effect.value,
                    "matched_rule": {
                        "id": rule.id,
                        "name": rule.name,
                        "slug": rule.slug,
                        "priority": rule.priority,
                    },
                    "actions": actions,
                    "reason": f"Matched rule: {rule.name}",
                }

        # No rule matched - default permit
        logger.info("policy.evaluate.no_match", scope=scope.value)
        return {
            "decision": "permit",
            "matched_rule": None,
            "actions": [],
            "reason": "No matching rules, default permit",
        }

    def _evaluate_conditions(
        self,
        conditions: dict[str, Any],
        context: dict[str, Any],
    ) -> bool:
        """
        Recursively evaluate condition tree.

        Condition structure:
        {
            "operator": "AND" | "OR",
            "rules": [
                {"field": "User-Name", "op": "eq", "value": "admin"},
                {"field": "NAS-IP-Address", "op": "ip_subnet", "value": "10.0.0.0/8"},
                {
                    "operator": "OR",
                    "rules": [...]
                }
            ]
        }

        Or simple single rule:
        {"field": "User-Name", "op": "contains", "value": "@mhs"}
        """
        if not conditions:
            return True  # Empty conditions = match all

        # Check if this is a group (has 'operator' and 'rules')
        if "operator" in conditions and "rules" in conditions:
            operator = conditions.get("operator", "AND")
            rules = conditions.get("rules", [])

            if not rules:
                return True

            if operator == LogicOperator.OR.value or operator == "OR":
                return any(self._evaluate_conditions(r, context) for r in rules)
            else:  # AND (default)
                return all(self._evaluate_conditions(r, context) for r in rules)

        # Single condition rule
        return self._evaluate_single_condition(conditions, context)

    def _evaluate_single_condition(
        self,
        condition: dict[str, Any],
        context: dict[str, Any],
    ) -> bool:
        """
        Evaluate a single condition against context.

        Condition:
        {"field": "User-Name", "op": "eq", "value": "admin"}
        """
        field = condition.get("field")
        op = condition.get("op", "eq")
        expected = condition.get("value")

        if not field:
            return False

        # Get actual value from context
        actual = context.get(field)

        # Handle missing field
        if actual is None:
            # 'neq' and 'not_in' should return True if field missing
            return op in (
                ComparisonOp.NEQ.value,
                ComparisonOp.NOT_IN.value,
                "neq",
                "not_in",
            )

        # Perform comparison
        try:
            return self._compare(op, actual, expected)
        except Exception as e:
            logger.warning(
                "policy.condition.error",
                field=field,
                op=op,
                error=str(e),
            )
            return False

    def _compare(self, op: str, actual: Any, expected: Any) -> bool:
        """
        Perform comparison based on operator.
        """
        # Normalize operator
        op = op.lower() if isinstance(op, str) else op

        if op in ("eq", ComparisonOp.EQ.value):
            return str(actual).lower() == str(expected).lower()

        elif op in ("neq", ComparisonOp.NEQ.value):
            return str(actual).lower() != str(expected).lower()

        elif op in ("in", ComparisonOp.IN.value):
            if isinstance(expected, list):
                return str(actual).lower() in [str(v).lower() for v in expected]
            return str(actual).lower() in str(expected).lower()

        elif op in ("not_in", ComparisonOp.NOT_IN.value):
            if isinstance(expected, list):
                return str(actual).lower() not in [str(v).lower() for v in expected]
            return str(actual).lower() not in str(expected).lower()

        elif op in ("contains", ComparisonOp.CONTAINS.value):
            return str(expected).lower() in str(actual).lower()

        elif op in ("regex", ComparisonOp.REGEX.value):
            pattern = re.compile(str(expected), re.IGNORECASE)
            return bool(pattern.search(str(actual)))

        elif op in ("gt", ComparisonOp.GT.value):
            return float(actual) > float(expected)

        elif op in ("lt", ComparisonOp.LT.value):
            return float(actual) < float(expected)

        elif op in ("ip_subnet", ComparisonOp.IP_SUBNET.value):
            try:
                ip = ipaddress.ip_address(str(actual))
                network = ipaddress.ip_network(str(expected), strict=False)
                return ip in network
            except ValueError:
                return False

        else:
            logger.warning("policy.unknown_operator", op=op)
            return False

    def _prepare_actions(
        self,
        actions: list[dict[str, Any]],
        context: dict[str, Any],
    ) -> list[dict[str, Any]]:
        """
        Prepare action list with variable substitution.

        Supports {{variable}} syntax for dynamic values.
        """
        prepared = []

        for action in actions:
            prepared_action = {}
            for key, value in action.items():
                if isinstance(value, str):
                    # Substitute {{variables}}
                    prepared_action[key] = self._substitute_variables(value, context)
                elif isinstance(value, dict):
                    prepared_action[key] = {
                        k: (
                            self._substitute_variables(v, context)
                            if isinstance(v, str)
                            else v
                        )
                        for k, v in value.items()
                    }
                else:
                    prepared_action[key] = value
            prepared.append(prepared_action)

        return prepared

    def _substitute_variables(self, template: str, context: dict[str, Any]) -> str:
        """
        Substitute {{variable}} with values from context.
        """
        import re

        def replacer(match: re.Match) -> str:
            var_name = match.group(1)
            return str(context.get(var_name, match.group(0)))

        return re.sub(r"\{\{(\w+(?:-\w+)*)\}\}", replacer, template)

    # ==========================================================================
    # BATCH EVALUATION (for pre-authorization)
    # ==========================================================================

    async def evaluate_all_scopes(
        self,
        session: AsyncSession,
        context: dict[str, Any],
    ) -> dict[str, dict[str, Any]]:
        """
        Evaluate all policy scopes for a context.

        Returns:
            Dict with results for each scope
        """
        results = {}
        for scope in PolicyScope:
            result = await self.evaluate_context(session, scope, context)
            results[scope.value] = result

        return results


# Singleton Instance
policy_service = PolicyService(PolicyRule)
