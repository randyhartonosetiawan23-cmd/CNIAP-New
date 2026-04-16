"""
Tests for identity/models/auth_types_model.py — Permission helpers.
Covers parse_permission_codes, permissions_to_codes, is_critical_permission,
is_read_only_permission, get_permissions_for_groups, validate_permission_dependencies,
get_permission_level, and get_all_required_permissions.
"""

import pytest
from app.domains.identity.models.auth_types_model import (
    Permission,
    get_all_required_permissions,
    get_permission_level,
    get_permissions_for_groups,
    is_critical_permission,
    is_read_only_permission,
    parse_permission_codes,
    permissions_to_codes,
    validate_permission_dependencies,
)


class TestPermissionHelpers:
    """Test suite for permission classification and dependency logic."""

    def test_parse_permission_codes(self):
        codes = ["iam:read", "radius:write", "invalid:perm"]
        perms = parse_permission_codes(codes)
        assert Permission.IAM_READ in perms
        assert Permission.RADIUS_WRITE in perms
        # Unknown code should be skipped (logged as warning)
        assert len(perms) == 2

    def test_permissions_to_codes(self):
        perms = [Permission.IAM_READ, Permission.RADIUS_WRITE]
        codes = permissions_to_codes(perms)
        assert "iam:read" in codes
        assert "radius:write" in codes

    def test_is_critical_permission(self):
        # By Enum
        assert is_critical_permission(Permission.IAM_ROLE_MANAGE) is True
        assert is_critical_permission(Permission.IAM_READ) is False
        # By String
        assert is_critical_permission("iam:role") is True
        assert is_critical_permission("iam:read") is False
        assert is_critical_permission("unknown") is False
        # Cover Enum branch specifically
        perm = Permission.IAM_ROLE_MANAGE
        assert is_critical_permission(perm) is True

    def test_is_read_only_permission(self):
        # By Enum
        assert is_read_only_permission(Permission.IAM_READ) is True
        assert is_read_only_permission(Permission.IAM_WRITE) is False
        # By String
        assert is_read_only_permission("iam:read") is True
        assert is_read_only_permission("iam:write") is False
        assert is_read_only_permission("unknown") is False
        # Cover Enum branch
        perm = Permission.IAM_READ
        assert is_read_only_permission(perm) is True

    def test_get_permissions_for_groups(self):
        perms = get_permissions_for_groups(["iam", "non_existent"])
        assert Permission.IAM_READ in perms
        assert Permission.IAM_WRITE in perms
        assert len(perms) > 0

    def test_validate_permission_dependencies(self):
        # 1. Valid: IAM_WRITE includes IAM_READ in dependencies
        valid_perms = [Permission.IAM_WRITE, Permission.IAM_READ]
        is_valid, errors = validate_permission_dependencies(valid_perms)
        assert is_valid is True
        assert len(errors) == 0

        # 2. Invalid: IAM_WRITE but missing IAM_READ
        invalid_perms = [Permission.IAM_WRITE]
        is_valid, errors = validate_permission_dependencies(invalid_perms)
        assert is_valid is False
        assert any("iam:write requires iam:read" in err for err in errors)

        # 3. Transitive dependency: POLICY_DELETE requires POLICY_READ and POLICY_WRITE
        invalid_transitive = [Permission.POLICY_DELETE, Permission.POLICY_READ]
        is_valid, errors = validate_permission_dependencies(invalid_transitive)
        assert is_valid is False
        assert any("policy:delete requires policy:write" in err for err in errors)

    def test_get_permission_level(self):
        assert get_permission_level(Permission.SETTINGS_SECURITY) == "critical"
        assert get_permission_level(Permission.IAM_READ) == "read"
        assert get_permission_level(Permission.IAM_WRITE) == "write"

    def test_get_all_required_permissions_recursive(self):
        """Test transitive dependency resolution."""
        # POLICY_DELETE -> [POLICY_READ, POLICY_WRITE]
        # POLICY_WRITE  -> [POLICY_READ]
        all_perms = get_all_required_permissions(Permission.POLICY_DELETE)
        
        assert Permission.POLICY_DELETE in all_perms
        assert Permission.POLICY_WRITE in all_perms
        assert Permission.POLICY_READ in all_perms
        assert len(all_perms) == 3

    def test_get_all_required_permissions_simple(self):
        all_perms = get_all_required_permissions(Permission.IAM_READ)
        assert all_perms == {Permission.IAM_READ}
