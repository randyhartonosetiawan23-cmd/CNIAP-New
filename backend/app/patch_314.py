"""CNIAP - Python 3.14 Compatibility Patch
Version: 1.0.1 (2026-04-25)
Standard: Engineering Integrity & Accuracy (Standard 2026)

This module implements "zero-day" patches for Python 3.14 breaking changes in introspection,
specifically targeting SQLModel/SQLAlchemy/FastAPI compatibility.
"""

import builtins
import typing
from typing import Any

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
    import typing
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
            if base.startswith(mod_name + "."):
                sub = base[len(mod_name)+1:]
                if hasattr(mod, sub): return getattr(mod, sub)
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
    import sqlalchemy.orm.util
    import sys
    
    _orig_extract_mapped_subtype = sqlalchemy.orm.util._extract_mapped_subtype

    def _safe_extract_mapped_subtype(raw_annotation: Any, *args: Any, **kwargs: Any) -> Any:
        """Patch for SQLAlchemy to handle ForwardRefs in Python 3.14."""
        # The error happens in: if raiseerr and "Mapped[" in raw_annotation:
        if hasattr(raw_annotation, "__forward_arg__"):
            # We must return something that SQLAlchemy can handle.
            # Usually it just wants to check if "Mapped[" is in the string representation.
            arg = getattr(raw_annotation, "__forward_arg__", "")
            if "Mapped[" in arg:
                # If it's a ForwardRef to a Mapped type, we might have issues.
                # But usually, it's just checking for the string.
                pass
            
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
            except Exception:
                pass

        return _orig_extract_mapped_subtype(raw_annotation, *args, **kwargs)

    # Patch in the main module
    sqlalchemy.orm.util._extract_mapped_subtype = _safe_extract_mapped_subtype
    
    # Patch in all OTHER already loaded modules to handle "from sqlalchemy.orm.util import ..."
    for name, mod in list(sys.modules.items()):
        if name.startswith("sqlalchemy."):
            if hasattr(mod, "_extract_mapped_subtype") and getattr(mod, "_extract_mapped_subtype") is _orig_extract_mapped_subtype:
                setattr(mod, "_extract_mapped_subtype", _safe_extract_mapped_subtype)
except (ImportError, AttributeError):
    pass

# 2. ForwardRef patches...

try:
    import annotationlib
except ImportError:
    annotationlib = None  # type: ignore

def _safe_fr_hash(self: Any) -> int:
    """Hash implementation that avoids unhashable cell errors."""
    return hash(
        (
            getattr(self, "__forward_arg__", str(self)),
            getattr(self, "__forward_module__", None),
        ),
    )

def _safe_fr_contains(self: Any, key: Any) -> bool:
    """Containment check that treats ForwardRef as its string argument."""
    return key in getattr(self, "__forward_arg__", "")

# Apply to all possible ForwardRef implementations
# [SECURITY] Disabled: Monkey-patching built-in ForwardRef can cause instability/crashes in Python 3.14 (Beta)
# for module in [typing, annotationlib]:
#     if module and hasattr(module, "ForwardRef"):
#         ref_class = module.ForwardRef
#         try:
#             # Check if it already has the method
#             has_contains = hasattr(ref_class, "__contains__")
# 
#             ref_class.__hash__ = _safe_fr_hash
#             ref_class.__contains__ = _safe_fr_contains
# 
#             print(f"[PATCH] Applied ForwardRef patch to {module.__name__}.ForwardRef (ID: {id(ref_class)}, Had contains: {has_contains})")
#         except Exception as e:
#             print(f"[PATCH] Failed to patch {module.__name__}.ForwardRef: {e}")

print("[PATCH] Python 3.14 Compatibility Module Loaded")

def apply_patch() -> None:
    """Helper to ensure the module is loaded and patch applied."""
    print("[PATCH] apply_patch() called")
