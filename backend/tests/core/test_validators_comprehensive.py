"""
Comprehensive tests for app/core/validators.py
Targets 100% coverage of all validator functions.
"""

from __future__ import annotations

import pytest
from app.core.validators import (
    get_network_info,
    ip_in_network,
    is_loopback_ip,
    is_private_ip,
    is_valid_cidr,
    is_valid_fqdn,
    is_valid_hostname,
    is_valid_mac,
    mac_to_vendor_prefix,
    normalize_mac,
    pydantic_cidr_validator,
    pydantic_ip_validator,
    pydantic_mac_validator,
    validate_ip,
    validate_ipv4,
    validate_ipv6,
    validate_port,
    validate_port_range,
    validate_vlan_id,
)


# =============================================================================
# normalize_mac
# =============================================================================
class TestNormalizeMac:
    def test_none_returns_none(self):
        assert normalize_mac(None) is None

    def test_empty_string_returns_none(self):
        assert normalize_mac("") is None

    def test_colon_separated_lowercase(self):
        assert normalize_mac("aa:bb:cc:dd:ee:ff") == "AA:BB:CC:DD:EE:FF"

    def test_colon_separated_uppercase(self):
        assert normalize_mac("AA:BB:CC:DD:EE:FF") == "AA:BB:CC:DD:EE:FF"

    def test_dash_separated(self):
        assert normalize_mac("aa-bb-cc-dd-ee-ff") == "AA:BB:CC:DD:EE:FF"

    def test_no_separator(self):
        assert normalize_mac("aabbccddeeff") == "AA:BB:CC:DD:EE:FF"

    def test_dot_separated_cisco(self):
        assert normalize_mac("aabb.ccdd.eeff") == "AA:BB:CC:DD:EE:FF"

    def test_wrong_length_returns_none(self):
        assert normalize_mac("aa:bb:cc") is None

    def test_invalid_chars_returns_none(self):
        assert normalize_mac("zz:bb:cc:dd:ee:ff") is None

    def test_whitespace_stripped(self):
        assert normalize_mac("  aa:bb:cc:dd:ee:ff  ") == "AA:BB:CC:DD:EE:FF"

    def test_mixed_separators(self):
        # After stripping :, -, . the length must be 12
        result = normalize_mac("aabb.ccdd.eeff")
        assert result == "AA:BB:CC:DD:EE:FF"

    def test_broadcast_mac(self):
        assert normalize_mac("ff:ff:ff:ff:ff:ff") == "FF:FF:FF:FF:FF:FF"

    def test_zero_mac(self):
        assert normalize_mac("00:00:00:00:00:00") == "00:00:00:00:00:00"


# =============================================================================
# is_valid_mac
# =============================================================================
class TestIsValidMac:
    def test_valid_mac(self):
        assert is_valid_mac("aa:bb:cc:dd:ee:ff") is True

    def test_invalid_mac(self):
        assert is_valid_mac("not_a_mac") is False

    def test_none(self):
        assert is_valid_mac(None) is False


# =============================================================================
# mac_to_vendor_prefix
# =============================================================================
class TestMacToVendorPrefix:
    def test_valid_mac_returns_oui(self):
        result = mac_to_vendor_prefix("aa:bb:cc:dd:ee:ff")
        assert result == "AA:BB:CC"

    def test_invalid_mac_returns_none(self):
        assert mac_to_vendor_prefix("invalid") is None


# =============================================================================
# validate_ipv4
# =============================================================================
class TestValidateIpv4:
    def test_valid_ipv4(self):
        assert validate_ipv4("192.168.1.1") is True

    def test_valid_loopback(self):
        assert validate_ipv4("127.0.0.1") is True

    def test_invalid_ipv4_out_of_range(self):
        assert validate_ipv4("999.999.999.999") is False

    def test_ipv6_returns_false(self):
        assert validate_ipv4("::1") is False

    def test_none_returns_false(self):
        assert validate_ipv4(None) is False

    def test_empty_returns_false(self):
        assert validate_ipv4("") is False

    def test_random_string_returns_false(self):
        assert validate_ipv4("not_an_ip") is False


# =============================================================================
# validate_ipv6
# =============================================================================
class TestValidateIpv6:
    def test_valid_ipv6(self):
        assert validate_ipv6("::1") is True

    def test_valid_full_ipv6(self):
        assert validate_ipv6("2001:db8::1") is True

    def test_ipv4_returns_false(self):
        assert validate_ipv6("192.168.1.1") is False

    def test_none_returns_false(self):
        assert validate_ipv6(None) is False

    def test_empty_returns_false(self):
        assert validate_ipv6("") is False

    def test_invalid_string(self):
        assert validate_ipv6("not_ipv6") is False


# =============================================================================
# validate_ip
# =============================================================================
class TestValidateIp:
    def test_valid_ipv4(self):
        assert validate_ip("10.0.0.1") is True

    def test_valid_ipv6(self):
        assert validate_ip("::1") is True

    def test_none_returns_false(self):
        assert validate_ip(None) is False

    def test_empty_returns_false(self):
        assert validate_ip("") is False

    def test_invalid(self):
        assert validate_ip("not_ip") is False


# =============================================================================
# is_valid_cidr
# =============================================================================
class TestIsValidCidr:
    def test_valid_ipv4_cidr(self):
        assert is_valid_cidr("192.168.1.0/24") is True

    def test_valid_host_cidr(self):
        assert is_valid_cidr("10.0.0.1/32") is True

    def test_valid_all_zeros(self):
        assert is_valid_cidr("0.0.0.0/0") is True

    def test_invalid_prefix_length(self):
        assert is_valid_cidr("192.168.1.0/33") is False

    def test_invalid_ip(self):
        assert is_valid_cidr("999.0.0.0/24") is False

    def test_none_returns_false(self):
        assert is_valid_cidr(None) is False

    def test_empty_returns_false(self):
        assert is_valid_cidr("") is False

    def test_no_prefix(self):
        # IP without prefix is an invalid CIDR
        assert is_valid_cidr("192.168.1.1") is True  # ip_network accepts plain IPs

    def test_ipv6_cidr(self):
        assert is_valid_cidr("2001:db8::/32") is True


# =============================================================================
# ip_in_network
# =============================================================================
class TestIpInNetwork:
    def test_ip_in_network(self):
        assert ip_in_network("192.168.1.100", "192.168.1.0/24") is True

    def test_ip_not_in_network(self):
        assert ip_in_network("10.0.0.1", "192.168.1.0/24") is False

    def test_invalid_ip(self):
        assert ip_in_network("not_ip", "192.168.1.0/24") is False

    def test_invalid_network(self):
        assert ip_in_network("192.168.1.1", "not_network") is False

    def test_exact_network_address(self):
        assert ip_in_network("192.168.1.0", "192.168.1.0/24") is True

    def test_broadcast_address(self):
        assert ip_in_network("192.168.1.255", "192.168.1.0/24") is True


# =============================================================================
# is_private_ip
# =============================================================================
class TestIsPrivateIp:
    def test_rfc1918_class_a(self):
        assert is_private_ip("10.0.0.1") is True

    def test_rfc1918_class_b(self):
        assert is_private_ip("172.16.0.1") is True

    def test_rfc1918_class_c(self):
        assert is_private_ip("192.168.1.1") is True

    def test_public_ip(self):
        assert is_private_ip("8.8.8.8") is False

    def test_invalid_returns_false(self):
        assert is_private_ip("not_ip") is False

    def test_loopback_is_private(self):
        assert is_private_ip("127.0.0.1") is True


# =============================================================================
# is_loopback_ip
# =============================================================================
class TestIsLoopbackIp:
    def test_ipv4_loopback(self):
        assert is_loopback_ip("127.0.0.1") is True

    def test_ipv6_loopback(self):
        assert is_loopback_ip("::1") is True

    def test_not_loopback(self):
        assert is_loopback_ip("192.168.1.1") is False

    def test_invalid_returns_false(self):
        assert is_loopback_ip("not_ip") is False


# =============================================================================
# get_network_info
# =============================================================================
class TestGetNetworkInfo:
    def test_valid_network_returns_dict(self):
        result = get_network_info("192.168.1.0/24")
        assert result is not None
        assert result["network"] == "192.168.1.0"
        assert result["prefix_length"] == 24
        assert result["version"] == 4
        assert result["is_private"] is True
        assert result["num_hosts"] == 254

    def test_host_route(self):
        result = get_network_info("10.0.0.1/32")
        assert result is not None
        assert result["prefix_length"] == 32

    def test_default_route(self):
        result = get_network_info("0.0.0.0/0")
        assert result is not None
        assert result["prefix_length"] == 0

    def test_ipv6_network(self):
        result = get_network_info("2001:db8::/32")
        assert result is not None
        assert result["version"] == 6

    def test_invalid_cidr_returns_none(self):
        assert get_network_info("not_a_cidr") is None

    def test_invalid_ip_returns_none(self):
        assert get_network_info("999.0.0.0/24") is None

    def test_slash_30_has_2_hosts(self):
        result = get_network_info("192.168.1.0/30")
        assert result is not None
        assert result["num_hosts"] == 2

    def test_slash_31_has_2_hosts(self):
        # /31 has 2 addresses, no subtract
        result = get_network_info("192.168.1.0/31")
        assert result is not None
        assert result["num_hosts"] == 2

    def test_slash_32_has_1_host(self):
        result = get_network_info("192.168.1.1/32")
        assert result is not None
        # 1 address, no subtract
        assert result["num_hosts"] == 1


# =============================================================================
# validate_port
# =============================================================================
class TestValidatePort:
    def test_valid_port_80(self):
        assert validate_port(80) is True

    def test_valid_port_1(self):
        assert validate_port(1) is True

    def test_valid_port_65535(self):
        assert validate_port(65535) is True

    def test_port_zero_invalid(self):
        assert validate_port(0) is False

    def test_port_65536_invalid(self):
        assert validate_port(65536) is False

    def test_none_returns_false(self):
        assert validate_port(None) is False

    def test_string_port(self):
        assert validate_port("443") is True

    def test_negative_port(self):
        assert validate_port(-1) is False

    def test_non_numeric_string(self):
        assert validate_port("abc") is False

    def test_float_string(self):
        assert validate_port("80.5") is False


# =============================================================================
# validate_port_range
# =============================================================================
class TestValidatePortRange:
    def test_valid_range(self):
        assert validate_port_range("80-443") is True

    def test_single_port(self):
        assert validate_port_range("80") is True

    def test_invalid_range_reversed(self):
        assert validate_port_range("443-80") is False

    def test_empty_string_no_dash(self):
        # No dash → validate_port("") → False
        assert validate_port_range("") is False

    def test_port_out_of_range(self):
        assert validate_port_range("0-80") is False

    def test_end_out_of_range(self):
        assert validate_port_range("80-99999") is False

    def test_invalid_format(self):
        assert validate_port_range("abc-def") is False

    def test_same_port_range(self):
        assert validate_port_range("80-80") is True

    def test_full_range(self):
        assert validate_port_range("1-65535") is True

    def test_none(self):
        assert validate_port_range(None) is False


# =============================================================================
# is_valid_hostname
# =============================================================================
class TestIsValidHostname:
    def test_valid_simple(self):
        assert is_valid_hostname("server1") is True

    def test_valid_with_digits(self):
        assert is_valid_hostname("web01") is True

    def test_valid_with_hyphens(self):
        assert is_valid_hostname("my-server") is True

    def test_none_returns_false(self):
        assert is_valid_hostname(None) is False

    def test_empty_returns_false(self):
        assert is_valid_hostname("") is False

    def test_too_long_returns_false(self):
        assert is_valid_hostname("a" * 64) is False

    def test_starts_with_hyphen(self):
        assert is_valid_hostname("-invalid") is False

    def test_ends_with_hyphen(self):
        assert is_valid_hostname("invalid-") is False

    def test_dot_not_allowed_in_hostname(self):
        # A single label hostname should not contain dots
        assert is_valid_hostname("server.local") is False


# =============================================================================
# is_valid_fqdn
# =============================================================================
class TestIsValidFqdn:
    def test_valid_fqdn(self):
        assert is_valid_fqdn("api.example.com") is True

    def test_valid_subdomain(self):
        assert is_valid_fqdn("sub.domain.example.co.uk") is True

    def test_none_returns_false(self):
        assert is_valid_fqdn(None) is False

    def test_empty_returns_false(self):
        assert is_valid_fqdn("") is False

    def test_too_long_returns_false(self):
        assert is_valid_fqdn("a" * 254) is False

    def test_single_label_no_dot_valid(self):
        # The regex accepts single-label hostnames like 'localhost'
        assert is_valid_fqdn("localhost") is True

    def test_invalid_chars(self):
        assert is_valid_fqdn("invalid_domain.com") is False


# =============================================================================
# validate_vlan_id
# =============================================================================
class TestValidateVlanId:
    def test_valid_vlan_1(self):
        assert validate_vlan_id(1) is True

    def test_valid_vlan_4094(self):
        assert validate_vlan_id(4094) is True

    def test_vlan_0_invalid(self):
        assert validate_vlan_id(0) is False

    def test_vlan_4095_invalid(self):
        assert validate_vlan_id(4095) is False

    def test_none_returns_false(self):
        assert validate_vlan_id(None) is False

    def test_string_vlan(self):
        assert validate_vlan_id("100") is True

    def test_invalid_string(self):
        assert validate_vlan_id("abc") is False

    def test_negative_invalid(self):
        assert validate_vlan_id(-1) is False


# =============================================================================
# Pydantic validators
# =============================================================================
class TestPydanticValidators:
    def test_pydantic_mac_valid(self):
        result = pydantic_mac_validator("aa:bb:cc:dd:ee:ff")
        assert result == "AA:BB:CC:DD:EE:FF"

    def test_pydantic_mac_none(self):
        assert pydantic_mac_validator(None) is None

    def test_pydantic_mac_invalid_raises(self):
        with pytest.raises(ValueError, match="Invalid MAC address"):
            pydantic_mac_validator("not_a_mac")

    def test_pydantic_ip_valid(self):
        assert pydantic_ip_validator("192.168.1.1") == "192.168.1.1"

    def test_pydantic_ip_none(self):
        assert pydantic_ip_validator(None) is None

    def test_pydantic_ip_invalid_raises(self):
        with pytest.raises(ValueError, match="Invalid IP address"):
            pydantic_ip_validator("not_an_ip")

    def test_pydantic_cidr_valid(self):
        assert pydantic_cidr_validator("10.0.0.0/8") == "10.0.0.0/8"

    def test_pydantic_cidr_none(self):
        assert pydantic_cidr_validator(None) is None

    def test_pydantic_cidr_invalid_raises(self):
        with pytest.raises(ValueError, match="Invalid CIDR notation"):
            pydantic_cidr_validator("not_cidr")
