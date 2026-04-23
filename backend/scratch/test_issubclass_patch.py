from typing import ForwardRef

import sqlmodel.main

_orig_issubclass = (
    builtins.issubclass if hasattr(builtins, "issubclass") else issubclass
)


def _safe_issubclass(cls, classinfo):
    if isinstance(cls, ForwardRef):
        return False
    try:
        return _orig_issubclass(cls, classinfo)
    except TypeError:
        return False


sqlmodel.main.issubclass = _safe_issubclass

# Check if it works
type_ = ForwardRef("SomeType")
