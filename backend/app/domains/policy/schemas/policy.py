import re
from datetime import datetime
from typing import TYPE_CHECKING, Any

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)

from app.domains.policy.models.policy import (
    ActionType,
    ComparisonOp,
    LogicOperator,
    PolicyEffect,
    PolicyObjectType,
    PolicyScope,
)


# ==============================================================================
# POLICY LOGIC STRUCTURES (Recursive & Strict)
# ==============================================================================


class PolicyConditionRule(BaseModel):
    """Leaf node dari logika kebijakan.
    Contoh: "radius.User-Name" == "guest"
    """

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    field: str = Field(
        ...,
        min_length=2,
        max_length=64,
        pattern=r"^[A-Za-z0-9_:.-]+$",  # Whitelist karakter aman untuk nama field
        description="Field context (mis. 'radius:User-Name', 'time:hour').",
    )
    operator: ComparisonOp = Field(..., description="Operator perbandingan.")
    value: Any = Field(
        ...,
        description="Nilai pembanding (String, Int, List, atau Regex).",
    )


class PolicyConditionGroup(BaseModel):
    """Node logika (AND/OR) yang bisa bersarang (Recursive).
    """

    model_config = ConfigDict(extra="forbid")

    operator: LogicOperator = Field(
        default=LogicOperator.AND,
        description="Logika penggabung (AND/OR).",
    )
    # [FIX UP007] Using pipe (|) instead of Union
    rules: list[PolicyConditionRule | PolicyConditionGroup] = Field(
        default_factory=list,
        description="List of conditions or sub-groups.",
    )


class PolicyAction(BaseModel):
    """Action definition when policy matches.
    """

    model_config = ConfigDict(extra="allow", str_strip_whitespace=True)

    type: ActionType = Field(..., description="Action type (Reply, Log, Webhook).")

    attr: str | None = Field(
        default=None,
        max_length=64,
        pattern=r"^[A-Za-z0-9_.-]+$",  # Radius attribute naming convention
        description="RADIUS attribute name (only if type=RADIUS_REPLY/CHECK).",
    )
    value: Any | None = Field(default=None, description="Attribute value.")

    # Additional parameters (e.g., URL for Webhook, Message for Log)
    params: dict[str, Any] = Field(
        default_factory=dict,
        description="Additional type-specific parameters.",
    )

    @model_validator(mode="after")
    def validate_action_consistency(self) -> PolicyAction:
        """Validate action integrity based on its type.
        """
        # If action is RADIUS reply/check, attribute and value are required
        if self.type in (ActionType.RADIUS_REPLY, ActionType.RADIUS_CHECK) and (
            not self.attr or self.value is None
        ):
            msg = f"Action type {self.type.name} requires 'attr' and 'value' fields."
            raise ValueError(msg)

        # If action is Webhook, URL parameter is required
        if self.type == ActionType.EXEC_WEBHOOK and "url" not in self.params:
            msg = "Action EXEC_WEBHOOK requires 'url' parameter."
            raise ValueError(msg)

        return self


# ==============================================================================
# POLICY RULE SCHEMAS (CRUD)
# ==============================================================================


class PolicyRuleBase(BaseModel):
    """Base Schema untuk Policy Rule.

    Security Note:
    - Input 'slug' divalidasi ketat.
    - Logic 'conditions' dan 'actions' sekarang terstruktur (bukan Dict liar).
    """

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: str = Field(..., min_length=3, max_length=100)

    slug: str = Field(
        ...,
        min_length=3,
        max_length=100,
        pattern=r"^[a-z0-9-_]+$",  # URL Safe & No Injection Chars
        description="Identifier unik URL-friendly.",
    )

    description: str | None = Field(default=None, max_length=255)

    scope: PolicyScope = Field(default=PolicyScope.AUTHORIZATION)
    priority: int = Field(default=50, ge=1, le=999)
    effect: PolicyEffect = Field(default=PolicyEffect.PERMIT)

    # Logic Engine (Structured Validation)
    conditions: PolicyConditionGroup = Field(
        default_factory=lambda: PolicyConditionGroup(operator=LogicOperator.AND, rules=[]),
        description="Struktur logika kondisi (Tree).",
    )

    actions: list[PolicyAction] = Field(
        default_factory=list,
        description="Daftar aksi yang dieksekusi.",
    )

    # Time Constraints
    valid_from: datetime | None = None
    valid_until: datetime | None = None

    is_active: bool = True
    tags: list[str] = Field(default_factory=list)

    @field_validator("tags")
    @classmethod
    def validate_tags(cls, v: list[str]) -> list[str]:
        # Validasi tag agar tidak mengandung karakter aneh
        cleaned = []
        for tag in v:
            if not re.match(r"^[a-z0-9-_]+$", tag):
                msg = f"Tag '{tag}' tidak valid. Gunakan huruf kecil, angka, -, _."
                raise ValueError(msg)
            cleaned.append(tag)
        return cleaned

    @model_validator(mode="after")
    def validate_time_range(self) -> PolicyRuleBase:
        """Pastikan End Time > Start Time jika keduanya ada."""
        if self.valid_from and self.valid_until and self.valid_until <= self.valid_from:
            msg = "valid_until harus lebih besar dari valid_from."
            raise ValueError(msg)
        return self


class PolicyRuleCreate(PolicyRuleBase):
    pass


class PolicyRuleUpdate(BaseModel):
    """Payload update (PATCH). Semua field opsional.
    """

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: str | None = Field(default=None, min_length=3, max_length=100)
    # Slug biasanya immutable, tapi jika diizinkan ubah, validasi tetap berlaku
    slug: str | None = Field(
        default=None,
        min_length=3,
        max_length=100,
        pattern=r"^[a-z0-9-_]+$",
    )
    description: str | None = Field(default=None, max_length=255)

    scope: PolicyScope | None = None
    priority: int | None = Field(default=None, ge=1, le=999)
    effect: PolicyEffect | None = None

    conditions: PolicyConditionGroup | None = None
    actions: list[PolicyAction] | None = None

    valid_from: datetime | None = None
    valid_until: datetime | None = None

    is_active: bool | None = None
    tags: list[str] | None = None

    @model_validator(mode="after")
    def validate_time_range(self) -> PolicyRuleUpdate:
        if self.valid_from and self.valid_until and self.valid_until <= self.valid_from:
            msg = "valid_until harus lebih besar dari valid_from."
            raise ValueError(msg)
        return self


class PolicyRulePublic(PolicyRuleBase):
    """Response Schema.
    Mengandung metadata audit dan tracking.
    """

    id: int
    version: int

    # Telemetry
    hit_count: int
    last_hit_at: datetime | None

    # Audit
    created_at: datetime
    updated_at: datetime | None = None
    created_by: str | None = None
    updated_by: str | None = None

    model_config = ConfigDict(from_attributes=True)


# ==============================================================================
# POLICY OBJECT SCHEMAS
# ==============================================================================


class PolicyObjectBase(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    type: PolicyObjectType
    items: list[str] = Field(default_factory=list)
    description: str | None = None


class PolicyObjectCreate(PolicyObjectBase):
    pass


class PolicyObjectUpdate(BaseModel):
    name: str | None = None
    items: list[str] | None = None
    description: str | None = None

    model_config = ConfigDict(extra="forbid")


class PolicyObjectRead(PolicyObjectBase):
    id: int
    created_at: datetime
    updated_at: datetime | None

    model_config = ConfigDict(from_attributes=True)


# Handle self-referencing and dependent models
PolicyConditionGroup.model_rebuild()
PolicyRuleBase.model_rebuild()
PolicyRulePublic.model_rebuild()
PolicyObjectRead.model_rebuild()
