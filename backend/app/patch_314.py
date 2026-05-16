"""CNIAP - Python 3.14 Compatibility Patch
Version: 1.0.1 (2026-04-25)
Standard: Engineering Integrity & Accuracy (Standard 2026)

This module implements "zero-day" patches for Python 3.14 breaking changes in introspection,
specifically targeting SQLModel/SQLAlchemy/FastAPI compatibility.
"""

import builtins
import typing
from typing import Any

from structlog import get_logger

_patch_logger = get_logger("patch.py314")

# [PATCH] Python 3.14 Compatibility fixes for introspection tools
# 1. Global issubclass patch: Python 3.14 is stricter with non-class arguments.
#    SQLModel and other libs often pass UnionTypes (e.g. int | None) to issubclass.
_orig_issubclass = builtins.issubclass

def _safe_issubclass(cls: Any, class_or_tuple: Any) -> bool:
    """Safe issubclass that returns False instead of raising TypeError for non-classes."""
    try:
        return _orig_issubclass(cls, class_or_tuple)
    except TypeError:
        return False

builtins.issubclass = _safe_issubclass

# 1.5. Patch SQLModel specifically (if already loaded or about to be)
try:
    import datetime
    import ipaddress
    import sys
    import uuid

    import sqlmodel.main

    _orig_get_sqlalchemy_type = sqlmodel.main.get_sqlalchemy_type

    def _resolve_base_type(arg: str) -> Any:
        """Best effort resolution of a type name string."""
        # Clean the argument (handle Union/Optional wrappers)
        base = arg.replace(" | None", "").replace("Optional[", "").replace("]", "").split("|")[0].strip()

        # 1. Check builtins
        if hasattr(builtins, base):
            return getattr(builtins, base)

        # 2. Check common modules
        for mod in [uuid, datetime, ipaddress, typing]:
            mod_name = getattr(mod, "__name__", "")
            if mod_name and base.startswith(mod_name + "."):
                sub = base[len(mod_name) + 1 :]
                if hasattr(mod, sub):
                    return getattr(mod, sub)
            if hasattr(mod, base):
                return getattr(mod, base)

        # 3. Dynamic lookup in app modules (for Enums/Models)
        # We only check modules that are already loaded to avoid side effects
        for name, mod in list(sys.modules.items()):
            if name.startswith("app."):
                if hasattr(mod, base):
                    return getattr(mod, base)
        return None

    def _safe_get_sqlalchemy_type(field: Any) -> Any:
        """Patch for SQLModel to resolve ForwardRefs in Python 3.14."""
        for attr in ["annotation", "type_"]:
            if hasattr(field, attr):
                ann = getattr(field, attr)
                if hasattr(ann, "__forward_arg__"):
                    arg = getattr(ann, "__forward_arg__", "")
                    resolved = _resolve_base_type(arg)
                    if resolved:
                        setattr(field, attr, resolved)

        return _orig_get_sqlalchemy_type(field)

    sqlmodel.main.get_sqlalchemy_type = _safe_get_sqlalchemy_type
except (ImportError, AttributeError):
    pass

# 1.7. Patch SQLAlchemy specifically
try:
    import sys

    import sqlalchemy.orm.util

    _orig_extract_mapped_subtype = sqlalchemy.orm.util._extract_mapped_subtype

    def _safe_extract_mapped_subtype(raw_annotation: Any, *args: Any, **kwargs: Any) -> Any:
        """Patch for SQLAlchemy to handle ForwardRefs in Python 3.14."""
        # The error happens in: if raiseerr and "Mapped[" in raw_annotation:
        if hasattr(raw_annotation, "__forward_arg__"):
            # Use a dummy proxy for the check
            class ForwardRefProxy:
                def __init__(self, ref: Any) -> None:
                    self._ref = ref
                def __contains__(self, key: Any) -> bool:
                    return key in getattr(self._ref, "__forward_arg__", "")
                def __getattr__(self, name: str) -> Any:
                    return getattr(self._ref, name)
                def __repr__(self) -> str:
                    return repr(self._ref)

            try:
                return _orig_extract_mapped_subtype(ForwardRefProxy(raw_annotation), *args, **kwargs)
            except Exception: # noqa: S110
                pass

        return _orig_extract_mapped_subtype(raw_annotation, *args, **kwargs)

    # Patch in the main module
    sqlalchemy.orm.util._extract_mapped_subtype = _safe_extract_mapped_subtype

    # Patch in all OTHER already loaded modules to handle "from sqlalchemy.orm.util import ..."
    for name, mod in list(sys.modules.items()):
        if name.startswith("sqlalchemy."):
            if hasattr(mod, "_extract_mapped_subtype") and mod._extract_mapped_subtype is _orig_extract_mapped_subtype:
                mod._extract_mapped_subtype = _safe_extract_mapped_subtype
except (ImportError, AttributeError):
    pass

# [OBSERVABILITY] Use standard logger for patch status
_patch_logger.info("python314.patch.loaded")

def apply_patch() -> None:
    """Helper to ensure the module is loaded and patch applied."""
    _patch_logger.debug("python314.apply_patch.called")
