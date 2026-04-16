"""
Policy Validation Schemas
OWASP ASVS V5.1.3: Input Validation
"""

from typing import Any, Literal

from pydantic import (
    BaseModel,
    Field,
    ValidationError,
    ValidationInfo,
    field_validator,
    model_validator,
)


class PolicyCondition(BaseModel):
    """
    Validation schema for policy conditions.

    Ensures that policy conditions follow strict schema to prevent:
    - SQL/NoSQL injection
    - Code injection
    - Logic bombs
    - Undefined behavior

    OWASP ASVS V5.1.3: Input validation on all untrusted data
    OWASP ASVS V5.3.1: Output encoding
    """

    operator: Literal["AND", "OR", "MATCH"] = Field(
        description="Logical operator to combine conditions. Use 'MATCH' for single field checks.",
    )

    field: str = Field(
        ...,
        max_length=100,
        description="Field name to evaluate (must be from allowed list)",
    )

    comparison: Literal[
        "eq",
        "neq",
        "in",
        "not_in",
        "contains",
        "regex",
        "gt",
        "lt",
        "ip_subnet",
        "time_range",
    ] = Field(description="Comparison operator")

    value: Any = Field(description="Value to compare against")

    # Optional nested conditions
    conditions: list[PolicyCondition] | None = Field(
        default=None,
        description="Nested conditions for complex logic",
    )

    @field_validator("field")
    @classmethod
    def validate_field_name(cls, v: str) -> str:
        """
        Validate field name against whitelist.

        Prevents injection attacks by limiting to known-safe fields.

        OWASP ASVS V5.1.1: Server-side input validation
        """
        # Whitelist of allowed context fields
        allowed_fields = {
            # RADIUS attributes
            "username",
            "calling_station_id",  # Client MAC
            "called_station_id",  # AP MAC/SSID
            "nas_ip_address",
            "nas_identifier",
            "nas_port_type",
            "service_type",
            "framed_ip_address",
            "framed_protocol",
            # Session context
            "session_id",
            "session_time",
            "idle_time",
            "input_octets",
            "output_octets",
            "input_packets",
            "output_packets",
            # User context
            "user_agent",
            "device_type",
            "group_membership",
            "quota_used",
            "quota_remaining",
            "session_count",
            "concurrent_sessions",
            # Time context
            "time_of_day",  # Format: HH:MM
            "day_of_week",  # 0-6 (Monday-Sunday)
            "month",
            "year",
            "is_weekend",
            "is_holiday",
            # Location context
            "site_code",
            "building_code",
            "room_name",
            "ap_name",
            # Security context
            "authentication_type",  # dot1x, hotspot, mab
            "mfa_verified",
            "risk_score",
            "country_code",
            "is_vpn",
        }

        if v not in allowed_fields:
            msg = f"Unknown field '{v}'. Must be one of: {sorted(allowed_fields)}"
            raise ValueError(msg)

        return v

    @field_validator("value")
    @classmethod
    def validate_value_type(cls, v: object, info: ValidationInfo) -> object:
        """
        Validate value type matches comparison operator.

        OWASP ASVS V5.1.4: Type validation
        """
        comparison = info.data.get("comparison")

        # For list operators, value must be a list
        if comparison in {"in", "not_in"} and not isinstance(v, list):
            msg = f"Value must be a list for '{comparison}' operator"
            raise ValueError(msg)

        # For regex, value must be a string
        if comparison == "regex" and not isinstance(v, str):
            msg = "Value must be a string for regex operator"
            raise ValueError(msg)

        # For numeric comparisons, value must be numeric
        if comparison in {"gt", "lt"} and not isinstance(v, int | float):
            msg = f"Value must be numeric for '{comparison}' operator"
            raise ValueError(msg)

        return v

    @model_validator(mode="after")
    def validate_logical_consistency(self) -> PolicyCondition:
        """
        Validate that nested conditions are logically consistent.

        OWASP ASVS V5.1.5: Schema validation
        """
        # If operator is AND/OR, must have nested conditions
        if self.operator in {"AND", "OR"} and (
            not self.conditions or len(self.conditions) < 2
        ):
            msg = f"Operator '{self.operator}' requires at least 2 nested conditions"
            raise ValueError(msg)

        return self


class PolicyAction(BaseModel):
    """
    Validation schema for policy actions.

    Ensures actions are properly formatted and parameters validated.

    OWASP ASVS V5.1.3: Input validation
    """

    type: Literal[
        "radius_reply",
        "radius_check",
        "radius_coa",
        "log_audit",
        "exec_webhook",
    ] = Field(description="Action type to execute")

    parameters: dict[str, Any] = Field(description="Action-specific parameters")

    @model_validator(mode="after")
    def validate_parameters(self) -> PolicyAction:
        """
        Validate parameters based on action type.

        Each action type has required/optional parameters.

        OWASP ASVS V5.1.3: Input validation
        """
        params = self.parameters

        if self.type == "radius_reply":
            self._validate_radius_reply(params)
        elif self.type == "radius_check":
            self._validate_radius_check(params)
        elif self.type == "radius_coa":
            self._validate_radius_coa(params)
        elif self.type == "log_audit":
            self._validate_log_audit(params)
        elif self.type == "exec_webhook":
            self._validate_exec_webhook(params)

        return self

    def _validate_radius_reply(self, params: dict[str, Any]) -> None:
        required = {"attribute", "value"}
        if not required.issubset(params.keys()):
            msg = f"radius_reply requires: {required}"
            raise ValueError(msg)

    def _validate_radius_check(self, params: dict[str, Any]) -> None:
        required = {"attribute", "operator", "value"}
        if not required.issubset(params.keys()):
            msg = f"radius_check requires: {required}"
            raise ValueError(msg)

    def _validate_radius_coa(self, params: dict[str, Any]) -> None:
        if "disconnect_reason" not in params and "attributes" not in params:
            msg = "radius_coa requires either 'disconnect_reason' or 'attributes'"
            raise ValueError(msg)

    def _validate_log_audit(self, params: dict[str, Any]) -> None:
        required = {"severity", "message"}
        if not required.issubset(params.keys()):
            msg = f"log_audit requires: {required}"
            raise ValueError(msg)

        if params["severity"] not in {"info", "warning", "error", "critical"}:
            msg = "severity must be: info, warning, error, or critical"
            raise ValueError(msg)

    def _validate_exec_webhook(self, params: dict[str, Any]) -> None:
        required = {"url", "method"}
        if not required.issubset(params.keys()):
            msg = f"exec_webhook requires: {required}"
            raise ValueError(msg)

        if params["method"] not in {"GET", "POST", "PUT", "PATCH"}:
            msg = "method must be: GET, POST, PUT, or PATCH"
            raise ValueError(msg)

        if not params["url"].startswith(("http://", "https://")):
            msg = "URL must start with http:// or https://"
            raise ValueError(msg)


class PolicyValidation(BaseModel):
    """
    Complete policy validation.

    Validates both conditions and actions together.
    """

    conditions: PolicyCondition
    actions: list[PolicyAction] = Field(min_length=1)

    @model_validator(mode="after")
    def validate_policy_safety(self) -> PolicyValidation:
        """
        Additional safety checks for dangerous combinations.

        OWASP ASVS V5.1.5: Business logic validation
        """
        # Check for dangerous wildcards
        # e.g., DENY all users without conditions
        if not self.conditions:
            for action in self.actions:
                if action.type == "radius_coa":
                    msg = "COA action without conditions is too dangerous"
                    raise ValueError(msg)

        return self


# Helper functions
def validate_policy_conditions(conditions: dict[str, Any]) -> tuple[bool, list[str]]:
    """
    Validate policy conditions against schema.

    Args:
        conditions: Conditions dictionary

    Returns:
        (is_valid, errors)
    """
    errors: list[str] = []

    try:
        PolicyCondition(**conditions)
    except (ValidationError, ValueError) as e:
        errors.append(f"Invalid conditions: {e}")

    return len(errors) == 0, errors


def validate_policy_actions(actions: list[dict[str, Any]]) -> tuple[bool, list[str]]:
    """
    Validate policy actions against schema.

    Args:
        actions: List of action dictionaries

    Returns:
        (is_valid, errors)
    """
    errors: list[str] = []

    for idx, action in enumerate(actions):
        try:
            PolicyAction(**action)
        except (ValidationError, ValueError) as e:
            errors.append(f"Action #{idx + 1} invalid: {e}")

    return len(errors) == 0, errors


def validate_complete_policy(
    conditions: dict[str, Any],
    actions: list[dict[str, Any]],
) -> tuple[bool, list[str]]:
    """
    Validate complete policy (conditions + actions).

    Args:
        conditions: Conditions dictionary
        actions: List of action dictionaries

    Returns:
        (is_valid, errors)
    """
    errors: list[str] = []

    try:
        PolicyValidation(conditions=conditions, actions=actions)
    except (ValidationError, ValueError) as e:
        errors.append(f"Policy validation failed: {e}")

    return len(errors) == 0, errors
