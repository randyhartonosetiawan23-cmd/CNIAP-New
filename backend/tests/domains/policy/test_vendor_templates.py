"""
Comprehensive Tests for Policy Engine Vendor Templates.

Tests:
1. ACL generation for each vendor
2. Input validation (command injection prevention)
3. IP/Port/Protocol validation
4. Edge cases and error handling

OWASP ASVS V5.1: Input validation
OWASP ASVS V5.3: Command injection prevention
"""

import pytest
from app.domains.policy.models.policy import (
    PolicyEffect,
    PolicyRule,
    PolicyScope,
)
from app.domains.policy.services.vendor_templates import (
    ArubaTemplate,
    CiscoIOSTemplate,
    JuniperTemplate,
    MikroTikTemplate,
    RuijieTemplate,
    UbiquitiTemplate,
    get_template,
)

# ==============================================================================
# FIXTURES
# ==============================================================================


@pytest.fixture
def sample_policy() -> PolicyRule:
    """Create a sample policy for testing."""
    return PolicyRule(
        id=1,
        name="Block IoT Devices",
        slug="block-iot-devices",
        scope=PolicyScope.AUTHORIZATION,
        effect=PolicyEffect.DENY,
        priority=10,
        conditions={
            "operator": "AND",
            "rules": [
                {"field": "src_ip", "op": "ip_subnet", "value": "10.0.0.0/24"},
                {"field": "dst_port", "op": "eq", "value": "443"},
                {"field": "protocol", "op": "eq", "value": "tcp"},
            ],
        },
        actions=[],
    )


@pytest.fixture
def permit_policy() -> PolicyRule:
    """Create a permit policy for testing."""
    return PolicyRule(
        id=2,
        name="Allow Admin Access",
        slug="allow-admin-access",
        scope=PolicyScope.AUTHORIZATION,
        effect=PolicyEffect.PERMIT,
        priority=5,
        conditions={
            "operator": "AND",
            "rules": [
                {"field": "src_ip", "op": "eq", "value": "192.168.1.100"},
                {"field": "dst_ip", "op": "eq", "value": "10.0.0.1"},
            ],
        },
        actions=[],
    )


# ==============================================================================
# TEMPLATE FACTORY TESTS
# ==============================================================================


class TestTemplateFactory:
    """Tests for the template factory function."""

    def test_get_cisco_template(self):
        """Test getting Cisco IOS template."""
        template = get_template("cisco_ios")
        assert isinstance(template, CiscoIOSTemplate)

    def test_get_cisco_alias(self):
        """Test getting Cisco template via alias."""
        template = get_template("cisco")
        assert isinstance(template, CiscoIOSTemplate)

    def test_get_mikrotik_template(self):
        """Test getting MikroTik template."""
        template = get_template("mikrotik")
        assert isinstance(template, MikroTikTemplate)

    def test_get_ubiquiti_template(self):
        """Test getting Ubiquiti template."""
        template = get_template("ubiquiti")
        assert isinstance(template, UbiquitiTemplate)

    def test_get_ruijie_template(self):
        """Test getting Ruijie template."""
        template = get_template("ruijie")
        assert isinstance(template, RuijieTemplate)

    def test_get_aruba_template(self):
        """Test getting Aruba template."""
        template = get_template("aruba")
        assert isinstance(template, ArubaTemplate)

    def test_get_juniper_template(self):
        """Test getting Juniper template."""
        template = get_template("juniper")
        assert isinstance(template, JuniperTemplate)

    def test_unsupported_vendor_raises(self):
        """Test that unsupported vendor raises ValueError."""
        with pytest.raises(ValueError, match="Unsupported vendor"):
            get_template("unknown_vendor")


# ==============================================================================
# CISCO IOS TESTS
# ==============================================================================


class TestCiscoIOSTemplate:
    """Tests for Cisco IOS ACL template."""

    def test_generate_deny_acl(self, sample_policy):
        """Test generating deny ACL."""
        template = CiscoIOSTemplate()
        commands = template.generate_acl(sample_policy)

        assert "configure terminal" in commands
        assert any("ip access-list extended CNIAP_1_" in cmd for cmd in commands)
        assert any("deny tcp" in cmd for cmd in commands)
        assert any("eq 443" in cmd for cmd in commands)
        assert "write memory" in commands

    def test_generate_permit_acl(self, permit_policy):
        """Test generating permit ACL."""
        template = CiscoIOSTemplate()
        commands = template.generate_acl(permit_policy)

        assert any("permit" in cmd for cmd in commands)

    def test_wildcard_mask_generation(self):
        """Test IP to wildcard mask conversion."""
        template = CiscoIOSTemplate()
        ip, wildcard = template.ip_to_wildcard("192.168.0.0/24")

        assert ip == "192.168.0.0"
        assert wildcard == "0.0.0.255"

    def test_remove_acl_commands(self):
        """Test ACL removal command generation."""
        template = CiscoIOSTemplate()
        commands = template.generate_remove_acl(1, "CNIAP_1_test")

        assert "no ip access-list extended CNIAP_1_test" in commands
        assert "write memory" in commands


# ==============================================================================
# MIKROTIK TESTS
# ==============================================================================


class TestMikroTikTemplate:
    """Tests for MikroTik firewall filter template."""

    def test_generate_firewall_rule(self, sample_policy):
        """Test generating firewall filter rule."""
        template = MikroTikTemplate()
        commands = template.generate_acl(sample_policy)

        assert len(commands) == 1
        cmd = commands[0]

        assert cmd.startswith("/ip firewall filter add")
        assert "chain=forward" in cmd
        assert "action=drop" in cmd
        assert "src-address=10.0.0.0/24" in cmd
        assert "dst-port=443" in cmd
        assert "protocol=tcp" in cmd

    def test_generate_api_commands(self, sample_policy):
        """Test generating API-compatible command structure."""
        template = MikroTikTemplate()
        api_data = template.generate_api_commands(sample_policy)

        assert api_data["chain"] == "forward"
        assert api_data["action"] == "drop"
        assert api_data["src-address"] == "10.0.0.0/24"
        assert api_data["dst-port"] == "443"
        assert api_data["protocol"] == "tcp"

    def test_address_list_generation(self):
        """Test address list creation commands."""
        template = MikroTikTemplate()
        addresses = ["10.0.0.1", "10.0.0.2", "192.168.1.0/24"]
        commands = template.generate_address_list("blacklist", addresses, "1d")

        assert any("address-list remove" in cmd for cmd in commands)
        assert any('list="blacklist"' in cmd for cmd in commands)
        assert any("timeout=1d" in cmd for cmd in commands)


# ==============================================================================
# SECURITY TESTS
# ==============================================================================


class TestSecurityValidation:
    """Security-focused tests for command injection prevention."""

    def test_acl_name_sanitization_removes_special_chars(self):
        """Test that special characters are removed from ACL names."""
        template = CiscoIOSTemplate()

        # Attempt command injection via name
        malicious_name = "test; rm -rf /"
        safe_name = template.sanitize_acl_name(malicious_name, 1)

        assert ";" not in safe_name
        assert " " not in safe_name
        assert safe_name.startswith("CNIAP_1_")

    def test_acl_name_sanitization_handles_backticks(self):
        """Test backtick removal from ACL names."""
        template = CiscoIOSTemplate()

        malicious_name = "`whoami`"
        safe_name = template.sanitize_acl_name(malicious_name, 1)

        assert "`" not in safe_name

    def test_ip_validation_rejects_invalid(self):
        """Test that invalid IPs are rejected."""
        template = CiscoIOSTemplate()

        assert template.validate_ip("10.0.0.1") is True
        assert template.validate_ip("10.0.0.0/24") is True
        assert template.validate_ip("invalid") is False
        assert template.validate_ip("; whoami") is False
        assert template.validate_ip("10.0.0.1; echo test") is False

    def test_port_validation_rejects_invalid(self):
        """Test that invalid ports are rejected."""
        template = CiscoIOSTemplate()

        assert template.validate_port(80) is True
        assert template.validate_port("443") is True
        assert template.validate_port(0) is False
        assert template.validate_port(65536) is False
        assert template.validate_port("abc") is False
        assert template.validate_port("-1") is False

    def test_protocol_normalization(self):
        """Test protocol name normalization."""
        template = CiscoIOSTemplate()

        assert template.validate_protocol("tcp") == "tcp"
        assert template.validate_protocol("TCP") == "tcp"
        assert template.validate_protocol("6") == "tcp"
        assert template.validate_protocol("udp") == "udp"
        assert template.validate_protocol("17") == "udp"
        assert template.validate_protocol("icmp") == "icmp"
        assert template.validate_protocol("invalid") is None


# ==============================================================================
# EDGE CASE TESTS
# ==============================================================================


class TestEdgeCases:
    """Tests for edge cases and boundary conditions."""

    def test_empty_conditions(self):
        """Test handling of policy with no conditions."""
        policy = PolicyRule(
            id=3,
            name="Empty Policy",
            slug="empty-policy",
            scope=PolicyScope.AUTHORIZATION,
            effect=PolicyEffect.DENY,
            priority=10,
            conditions={},  # Empty conditions
            actions=[],
        )

        template = CiscoIOSTemplate()
        commands = template.generate_acl(policy)

        # Should still generate valid commands with 'any' source/dest
        assert len(commands) > 0
        assert any("any" in cmd for cmd in commands)

    def test_very_long_policy_name_truncated(self):
        """Test that very long policy names are truncated."""
        template = CiscoIOSTemplate()
        long_name = "A" * 100
        safe_name = template.sanitize_acl_name(long_name, 999)

        assert len(safe_name) <= template.MAX_ACL_NAME_LENGTH

    def test_condition_extraction_handles_nested_rules(self):
        """Test extraction of conditions from nested structure."""
        policy = PolicyRule(
            id=4,
            name="Nested Policy",
            slug="nested-policy",
            scope=PolicyScope.AUTHORIZATION,
            effect=PolicyEffect.DENY,
            priority=10,
            conditions={
                "operator": "OR",
                "rules": [
                    {"field": "src_ip", "op": "eq", "value": "10.0.0.1"},
                    {"field": "dst_port", "op": "eq", "value": "22"},
                ],
            },
            actions=[],
        )

        template = CiscoIOSTemplate()
        extracted = template.extract_conditions(policy)

        assert extracted["src_ip"] == "10.0.0.1"
        assert extracted["dst_port"] == 22


# ==============================================================================
# VENDOR-SPECIFIC TESTS
# ==============================================================================


class TestRuijieTemplate:
    """Test Ruijie inherits correctly from Cisco."""

    def test_ruijie_uses_copy_command(self, sample_policy):
        """Test Ruijie uses 'copy running-config' instead of 'write memory'."""
        template = RuijieTemplate()
        commands = template.generate_acl(sample_policy)

        assert "write memory" not in commands
        assert "copy running-config startup-config" in commands


class TestJuniperTemplate:
    """Tests for Juniper JUNOS template."""

    def test_generate_junos_filter(self, sample_policy):
        """Test JUNOS firewall filter generation."""
        template = JuniperTemplate()
        commands = template.generate_acl(sample_policy)

        assert "configure" in commands
        assert any("set firewall family inet filter" in cmd for cmd in commands)
        assert any("then discard" in cmd for cmd in commands)
        assert "commit" in commands

    def test_srx_security_policy(self, sample_policy):
        """Test SRX-specific security policy generation."""
        template = JuniperTemplate()
        commands = template.generate_srx_security_policy(sample_policy)

        assert any("set security policies" in cmd for cmd in commands)
        assert any("then deny" in cmd for cmd in commands)


class TestArubaTemplate:
    """Tests for Aruba role-based ACL template."""

    def test_generate_session_acl(self, sample_policy):
        """Test Aruba session ACL generation."""
        template = ArubaTemplate()
        commands = template.generate_acl(sample_policy)

        assert any("ip access-list session" in cmd for cmd in commands)
        assert any("user-role" in cmd for cmd in commands)
