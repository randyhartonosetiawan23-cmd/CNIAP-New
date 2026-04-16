"""
Logging Utils Unit Tests.

Tests for structlog configuration and IPAnonymizer class.
"""

import pytest
from app.core.logging_utils import SENSITIVE_IP_KEYS, IPAnonymizer


class TestIPAnonymizer:
    """Unit tests for IPAnonymizer processor."""

    @pytest.fixture
    def anonymizer(self) -> IPAnonymizer:
        """Create IPAnonymizer instance with test salt."""
        return IPAnonymizer(salt="test_salt")

    def test_hash_ip_returns_8_chars(self, anonymizer: IPAnonymizer) -> None:
        """Hashed IP should be truncated to 8 characters."""
        result = anonymizer._hash_ip("192.168.1.1")
        assert len(result) == 8
        assert result.isalnum()

    def test_hash_ip_is_deterministic(self, anonymizer: IPAnonymizer) -> None:
        """Same IP with same salt should produce same hash."""
        ip = "10.0.0.1"
        result1 = anonymizer._hash_ip(ip)
        result2 = anonymizer._hash_ip(ip)
        assert result1 == result2

    def test_hash_ip_different_for_different_ips(
        self,
        anonymizer: IPAnonymizer,
    ) -> None:
        """Different IPs should produce different hashes."""
        hash1 = anonymizer._hash_ip("192.168.1.1")
        hash2 = anonymizer._hash_ip("192.168.1.2")
        assert hash1 != hash2

    def test_hash_ip_different_salts_different_hashes(self) -> None:
        """Same IP with different salts should produce different hashes."""
        anon1 = IPAnonymizer(salt="salt1")
        anon2 = IPAnonymizer(salt="salt2")

        ip = "10.0.0.1"
        assert anon1._hash_ip(ip) != anon2._hash_ip(ip)

    def test_process_dict_hashes_known_ip_keys(self, anonymizer: IPAnonymizer) -> None:
        """Known IP keys should be hashed."""
        event = {"src_ip": "192.168.1.1", "dst_ip": "10.0.0.1", "message": "test"}

        result = anonymizer._process_dict(event.copy())

        assert result["src_ip"] != "192.168.1.1"
        assert result["dst_ip"] != "10.0.0.1"
        assert result["message"] == "test"  # Non-IP key unchanged

    def test_process_dict_recursive(self, anonymizer: IPAnonymizer) -> None:
        """Nested dictionaries should be processed."""
        event = {"context": {"remote_addr": "203.0.113.5"}}

        result = anonymizer._process_dict(event.copy())

        assert result["context"]["remote_addr"] != "203.0.113.5"

    def test_process_dict_handles_lists(self, anonymizer: IPAnonymizer) -> None:
        """Lists of dicts should be processed."""
        event = {"connections": [{"client_ip": "1.2.3.4"}, {"client_ip": "5.6.7.8"}]}

        result = anonymizer._process_dict(event.copy())

        assert result["connections"][0]["client_ip"] != "1.2.3.4"
        assert result["connections"][1]["client_ip"] != "5.6.7.8"

    def test_callable_interface(self, anonymizer: IPAnonymizer) -> None:
        """IPAnonymizer should be callable as structlog processor."""
        event = {"src_ip": "192.168.1.1"}

        result = anonymizer(None, "info", event.copy())

        assert result["src_ip"] != "192.168.1.1"


class TestSensitiveIPKeys:
    """Tests for SENSITIVE_IP_KEYS configuration."""

    def test_common_ip_keys_included(self) -> None:
        """Common IP field names should be in the set."""
        expected_keys = ["ip", "src_ip", "dst_ip", "client_ip", "remote_addr"]
        for key in expected_keys:
            assert key in SENSITIVE_IP_KEYS

    def test_radius_ip_keys_included(self) -> None:
        """RADIUS-specific IP fields should be included."""
        radius_keys = ["nas_ip", "framed_ip", "framed_ip_address"]
        for key in radius_keys:
            assert key in SENSITIVE_IP_KEYS

    def test_case_insensitive_matching(self) -> None:
        """Keys are lowercase for case-insensitive matching."""
        for key in SENSITIVE_IP_KEYS:
            assert key == key.lower()
