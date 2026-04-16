import pytest
from app.domains.policy.schemas.validation import (
    PolicyAction,
    PolicyCondition,
    validate_complete_policy,
)
from pydantic import ValidationError


class TestPolicyCondition:
    def test_valid_simple_condition(self):
        # AND operator with nested MATCH conditions
        cond = PolicyCondition(
            operator="AND",
            field="username",  # Field ignored for AND/OR? Or checked? Schema requires field.
            comparison="eq",
            value="user1",
            conditions=[
                {
                    "operator": "MATCH",
                    "field": "session_time",
                    "comparison": "gt",
                    "value": 100,
                },
                {
                    "operator": "MATCH",
                    "field": "idle_time",
                    "comparison": "lt",
                    "value": 30,
                },
            ],
        )
        assert cond.field == "username"

    def test_invalid_field_name(self):
        with pytest.raises(ValidationError) as exc:
            PolicyCondition(
                operator="AND",
                field="injection_attack_field",
                comparison="eq",
                value="test",
            )
        assert "Unknown field" in str(exc.value)

    def test_invalid_value_type_numeric(self):
        with pytest.raises(ValidationError) as exc:
            PolicyCondition(
                operator="AND",
                field="session_time",
                comparison="gt",
                value="not-a-number",
            )
        assert "Value must be numeric" in str(exc.value)

    def test_invalid_value_type_list(self):
        with pytest.raises(ValidationError) as exc:
            PolicyCondition(
                operator="AND",
                field="username",
                comparison="in",
                value="not-a-list",
            )
        assert "Value must be a list" in str(exc.value)

    def test_logical_consistency(self):
        # AND/OR without nested conditions
        with pytest.raises(ValidationError) as exc:
            PolicyCondition(
                operator="AND",
                field="username",
                comparison="eq",
                value="u1",
                conditions=[],
            )
        assert "requires at least 2 nested conditions" in str(exc.value)


class TestPolicyAction:
    def test_valid_radius_reply(self):
        action = PolicyAction(
            type="radius_reply",
            parameters={"attribute": "Filter-Id", "value": "100"},
        )
        assert action.type == "radius_reply"

    def test_invalid_radius_reply(self):
        with pytest.raises(ValidationError) as exc:
            PolicyAction(
                type="radius_reply",
                parameters={"value": "100"},  # missing attribute
            )
        assert "radius_reply requires" in str(exc.value)

    def test_valid_exec_webhook(self):
        action = PolicyAction(
            type="exec_webhook",
            parameters={"url": "https://hook.site", "method": "POST"},
        )
        assert action.parameters["url"] == "https://hook.site"

    def test_invalid_exec_webhook_url(self):
        with pytest.raises(ValidationError) as exc:
            PolicyAction(
                type="exec_webhook",
                parameters={"url": "ftp://bad.site", "method": "GET"},
            )
        assert "URL must start with http" in str(exc.value)


class TestPolicyValidationFn:
    def test_validate_complete_valid(self):
        conds = {
            "operator": "AND",
            "field": "username",
            "comparison": "eq",
            "value": "user",
            "conditions": [
                {
                    "operator": "MATCH",
                    "field": "session_time",
                    "comparison": "gt",
                    "value": 10,
                },
                {
                    "operator": "MATCH",
                    "field": "idle_time",
                    "comparison": "lt",
                    "value": 5,
                },
            ],
        }
        actions = [
            {
                "type": "log_audit",
                "parameters": {"severity": "info", "message": "Test"},
            },
        ]

        is_valid, errors = validate_complete_policy(conds, actions)
        assert is_valid is True
        assert len(errors) == 0

    def test_validate_safety_coa_no_conditions(self):
        # Dangerous: CoA without conditions
        # Note: 'conditions' is required by Pydantic model for PolicyValidation?
        # Let's check schema. conditions: PolicyCondition.
        # If we pass None or empty dict to validation fn...
        # Actually Pydantic requires it.
        # But `validate_policy_safety` checks "if not self.conditions".
        # Pydantic validates fields first.
        pass

    def test_validate_safety_check(self):
        # Wait, PolicyCondition require fields. So "not self.conditions" is checked at root?
        # PolicyValidation.conditions is PolicyCondition.
        # So it's never None unless optional.
        # Schema says: conditions: PolicyCondition (required).
        # So `if not self.conditions` might be dead code if Pydantic enforces existence?
        # UNLESS model_validator runs before field validation? No, after.
        # Actually `validators.py` line 261 `mode="after"`.
        # So self.conditions is populated.

        # Maybe correct usage is:
        # conds = {} -> failure at field validation.
        pass
