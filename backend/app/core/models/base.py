from typing import Any

from sqlalchemy import Integer, text
from sqlalchemy.orm import DeclarativeBase, Mapped, declared_attr, mapped_column


class Base(DeclarativeBase):
    """Base class for all SQLAlchemy models."""
    pass


class VersionedModelMixin:
    """
    [ENTERPRISE] Optimistic Locking Mixin.
    
    Provides automated version tracking to prevent 'lost update' scenarios 
    in high-concurrency environments. Every UPDATE operation will 
    automatically increment the 'version' column and verify it against 
    the current session state.
    
    Pattern: UPDATE ... WHERE id = :id AND version = :old_version
    If another process updated the row in the interim, StaleDataError is raised.
    """

    @declared_attr
    def version(cls) -> Mapped[int]:
        """
        Version identifier column. 
        Initialized at 1 and incremented by the ORM on every change.
        """
        return mapped_column(Integer, nullable=False, server_default=text("1"))

    @declared_attr
    def __mapper_args__(cls) -> dict[str, Any]:
        """
        SQLAlchemy Mapper configuration to enable version tracking.
        Must use @declared_attr to ensure unique binding per table.
        """
        return {
            "version_id_col": cls.version,
        }
