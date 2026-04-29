from typing import TYPE_CHECKING

from sqlalchemy import Column, DateTime, UniqueConstraint, text
from sqlmodel import Field, SQLModel

from app.core.models.base import VersionedModelMixin
from app.domains.radius.models.radius_models import utcnow

from datetime import datetime

if TYPE_CHECKING:
    pass


class RadiusDictionaryAttribute(SQLModel, VersionedModelMixin, table=True):
    """[DICTIONARY] Metadata for RADIUS Attributes.
    Used for UI auto-completion and validation.
    """

    __tablename__ = "radius_dictionary_attributes"
    __table_args__ = (
        UniqueConstraint("vendor", "name", name="uq_dictionary_vendor_name"),
    )

    id: int | None = Field(default=None, primary_key=True)

    # Identity
    name: str = Field(
        index=True,
        max_length=64,
        nullable=False,
        description="Attribute Name (e.g. Mikrotik-Rate-Limit)",
    )
    vendor: str = Field(
        index=True,
        max_length=64,
        nullable=False,
        description="Vendor Name (e.g. Mikrotik, Cisco, Standard)",
    )

    # Type Info
    type: str = Field(
        max_length=32,
        nullable=False,
        description="Data type: string, integer, ipaddr, etc.",
    )
    has_values: bool = Field(
        default=False,
        description="If True, check radius_dictionary_values table",
    )

    # UI Helpers
    description: str | None = Field(default=None, max_length=500)
    is_common: bool = Field(default=False, description="Show in basic view")

    # Metadata
    is_seeded: bool = Field(default=False, description="System seeded attribute")
    created_at: datetime = Field(
        default_factory=utcnow,
        sa_column=Column(
            DateTime(timezone=True),
            server_default=text("now()"),
            nullable=False,
        ),
    )


class RadiusDictionaryValue(SQLModel, table=True):
    """[DICTIONARY] Predefined values for ENUM attributes.
    Example: Service-Type = Framed-User, Login-User, etc.
    """

    __tablename__ = "radius_dictionary_values"
    __table_args__ = (
        UniqueConstraint("attribute_id", "value_name", name="uq_dict_val_name"),
    )

    id: int | None = Field(default=None, primary_key=True)
    attribute_id: int = Field(
        foreign_key="radius_dictionary_attributes.id",
        nullable=False,
    )

    value_name: str = Field(
        max_length=64,
        nullable=False,
        description="Name (e.g. Framed-User)",
    )
    value_data: str = Field(
        max_length=64,
        nullable=False,
        description="Create value (e.g. 2)",
    )

    description: str | None = Field(default=None, max_length=200)

RadiusDictionaryAttribute.model_rebuild()
RadiusDictionaryValue.model_rebuild()
