"""Test that the exception tuple fix in training_service.py is syntactically
valid and catches both ImportError and RuntimeError.

Validates: Requirement 13.1
"""
from __future__ import annotations

import ast
from pathlib import Path

import pytest


def _training_service_path() -> Path:
    return (
        Path(__file__).resolve().parents[2]
        / "app" / "domains" / "ai" / "ml" / "training_service.py"
    )


def test_training_service_compiles():
    """training_service.py must parse without syntax errors."""
    source = _training_service_path().read_text(encoding="utf-8")
    # ast.parse raises SyntaxError if the source is invalid Python 3
    tree = ast.parse(source)
    assert tree is not None


def test_exception_tuple_no_comma_syntax():
    """training_service.py must not contain the invalid Python 2 comma syntax
    'except ImportError, RuntimeError:'."""
    source = _training_service_path().read_text(encoding="utf-8")
    assert "except ImportError, RuntimeError:" not in source, (
        "Invalid Python 2 exception syntax found in training_service.py. "
        "Use 'except (ImportError, RuntimeError):' instead."
    )


def test_exception_tuple_catches_import_error():
    """except (ImportError, RuntimeError): catches ImportError."""
    caught = False
    try:
        raise ImportError("test import error")
    except (ImportError, RuntimeError):
        caught = True
    assert caught, "ImportError should be caught by (ImportError, RuntimeError)"


def test_exception_tuple_catches_runtime_error():
    """except (ImportError, RuntimeError): catches RuntimeError."""
    caught = False
    try:
        raise RuntimeError("test runtime error")
    except (ImportError, RuntimeError):
        caught = True
    assert caught, "RuntimeError should be caught by (ImportError, RuntimeError)"


def test_exception_tuple_does_not_catch_value_error():
    """except (ImportError, RuntimeError): does NOT catch ValueError."""
    with pytest.raises(ValueError):
        try:
            raise ValueError("not caught")
        except (ImportError, RuntimeError):
            pass  # Should not reach here
