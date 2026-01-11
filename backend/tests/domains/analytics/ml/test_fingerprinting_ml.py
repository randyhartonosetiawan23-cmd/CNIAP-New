"""
ML Device Fingerprinting Tests.

Comprehensive tests for FingerprintingService.
"""

from __future__ import annotations

from app.domains.analytics.ml.fingerprinting import (
    DeviceFingerprint,
    FingerprintingService,
    fingerprinting_service,
)


class TestDeviceFingerprint:
    """Tests for DeviceFingerprint dataclass."""

    def test_fingerprint_creation(self) -> None:
        """Test DeviceFingerprint dataclass instantiation."""
        fp = DeviceFingerprint(
            mac_address="AA:BB:CC:DD:EE:FF",
            vendor="Apple",
            device_type="Mobile",
            confidence=0.85,
        )
        assert fp.mac_address == "AA:BB:CC:DD:EE:FF"
        assert fp.vendor == "Apple"
        assert fp.device_type == "Mobile"
        assert fp.confidence == 0.85

    def test_fingerprint_unknown(self) -> None:
        """Test unknown device fingerprint."""
        fp = DeviceFingerprint(
            mac_address="11:22:33:44:55:66",
            vendor="Unknown",
            device_type="Unknown",
            confidence=0.1,
        )
        assert fp.vendor == "Unknown"
        assert fp.confidence == 0.1


class TestFingerprintingService:
    """Tests for FingerprintingService."""

    def test_service_initialization(self) -> None:
        """Test FingerprintingService initializes correctly."""
        service = FingerprintingService()
        assert service.OUI_MAP is not None
        assert len(service.OUI_MAP) > 0
        assert len(service.PATTERNS) > 0

    def test_lookup_vendor_static_oui(self) -> None:
        """Test vendor lookup from static OUI map."""
        service = FingerprintingService()
        service._mac_lookup = None  # Force fallback

        # Test VMware
        vendor, confidence = service._lookup_vendor("00:0C:29:AA:BB:CC")
        assert vendor == "VMware"
        assert confidence == 0.5

    def test_lookup_vendor_raspberry_pi(self) -> None:
        """Test Raspberry Pi OUI detection."""
        service = FingerprintingService()
        service._mac_lookup = None

        vendor, _ = service._lookup_vendor("DC:A6:32:11:22:33")
        assert vendor == "Raspberry Pi"

    def test_lookup_vendor_unknown(self) -> None:
        """Test unknown vendor."""
        service = FingerprintingService()
        service._mac_lookup = None

        vendor, confidence = service._lookup_vendor("99:99:99:99:99:99")
        assert vendor == "Unknown"
        assert confidence == 0.0

    def test_fingerprint_device_apple(self) -> None:
        """Test fingerprinting Apple device."""
        service = FingerprintingService()
        service._mac_lookup = None

        fp = service.fingerprint_device("F0:9E:63:11:22:33")
        assert fp.vendor == "Apple"
        assert fp.device_type == "Apple Device"

    def test_fingerprint_device_vmware(self) -> None:
        """Test fingerprinting VMware device."""
        service = FingerprintingService()
        service._mac_lookup = None

        fp = service.fingerprint_device("00:50:56:AA:BB:CC")
        assert fp.vendor == "VMware"
        assert fp.device_type == "Virtual Machine"

    def test_fingerprint_device_raspberry_pi(self) -> None:
        """Test fingerprinting Raspberry Pi."""
        service = FingerprintingService()
        service._mac_lookup = None

        fp = service.fingerprint_device("B8:27:EB:11:22:33")
        assert fp.vendor == "Raspberry Pi"
        assert fp.device_type == "IoT"

    def test_fingerprint_from_hostname_android(self) -> None:
        """Test fingerprinting from Android hostname."""
        service = FingerprintingService()
        service._mac_lookup = None

        fp = service.fingerprint_device("99:99:99:99:99:99", hostname="android-abc123")
        assert fp.device_type == "Mobile"
        assert fp.vendor == "Android"

    def test_fingerprint_from_hostname_iphone(self) -> None:
        """Test fingerprinting from iPhone hostname."""
        service = FingerprintingService()
        service._mac_lookup = None

        fp = service.fingerprint_device("99:99:99:99:99:99", hostname="Johns-iPhone")
        assert fp.device_type == "Mobile"
        assert fp.vendor == "Apple"

    def test_fingerprint_from_hostname_macbook(self) -> None:
        """Test fingerprinting from MacBook hostname."""
        service = FingerprintingService()
        service._mac_lookup = None

        fp = service.fingerprint_device("99:99:99:99:99:99", hostname="MacBook-Pro-123")
        assert fp.device_type == "Laptop"
        assert fp.vendor == "Apple"

    def test_fingerprint_from_hostname_printer(self) -> None:
        """Test fingerprinting printer from hostname."""
        service = FingerprintingService()
        service._mac_lookup = None

        fp = service.fingerprint_device(
            "99:99:99:99:99:99", hostname="HP-LaserJet-Printer"
        )
        assert fp.device_type == "IoT"
        assert fp.vendor == "Printer"

    def test_fingerprint_confidence_boost_hostname(self) -> None:
        """Test that hostname match boosts confidence."""
        service = FingerprintingService()
        service._mac_lookup = None

        # Unknown MAC with known hostname pattern
        fp = service.fingerprint_device("99:99:99:99:99:99", hostname="android-device")
        # Base confidence should be boosted
        assert fp.confidence > 0.1

    def test_fingerprint_unknown_device(self) -> None:
        """Test fingerprinting completely unknown device."""
        service = FingerprintingService()
        service._mac_lookup = None

        fp = service.fingerprint_device("99:99:99:99:99:99")
        assert fp.vendor == "Unknown"
        assert fp.device_type == "Unknown"
        assert fp.confidence == 0.1  # Low confidence default


class TestFingerprintingServiceBatch:
    """Tests for batch fingerprinting."""

    def test_identify_all_empty(self) -> None:
        """Test identify_all with empty list."""
        service = FingerprintingService()
        results = service.identify_all([])
        assert results == []

    def test_identify_all_multiple_devices(self) -> None:
        """Test identify_all with multiple devices."""
        service = FingerprintingService()
        service._mac_lookup = None

        devices = [
            {"mac_address": "00:0C:29:11:22:33", "hostname": "vmware-guest"},
            {"mac_address": "DC:A6:32:AA:BB:CC", "hostname": "raspberrypi"},
            {"mac_address": "99:99:99:99:99:99", "hostname": "android-phone"},
        ]

        results = service.identify_all(devices)

        assert len(results) == 3
        assert all(isinstance(r, DeviceFingerprint) for r in results)

    def test_identify_all_without_hostname(self) -> None:
        """Test identify_all when hostname is missing."""
        service = FingerprintingService()
        service._mac_lookup = None

        devices = [
            {"mac_address": "00:0C:29:11:22:33"},
            {"mac_address": "F0:9E:63:AA:BB:CC"},
        ]

        results = service.identify_all(devices)

        assert len(results) == 2
        assert results[0].vendor == "VMware"
        assert results[1].vendor == "Apple"


class TestFingerprintingServiceEdgeCases:
    """Edge case tests for FingerprintingService."""

    def test_singleton_instance(self) -> None:
        """Test that fingerprinting_service is a singleton."""
        assert fingerprinting_service is not None
        assert isinstance(fingerprinting_service, FingerprintingService)

    def test_oui_map_not_empty(self) -> None:
        """Test that OUI_MAP is populated."""
        service = FingerprintingService()
        assert len(service.OUI_MAP) >= 10

    def test_patterns_not_empty(self) -> None:
        """Test that PATTERNS is populated."""
        service = FingerprintingService()
        assert len(service.PATTERNS) >= 5

    def test_mac_lookup_integration(self) -> None:
        """Test integration with mac-vendor-lookup library."""
        service = FingerprintingService()

        # If mac-vendor-lookup is available, test it
        if service._mac_lookup is not None:
            vendor, confidence = service._lookup_vendor("00:0C:29:11:22:33")
            # Should find VMware either from library or fallback
            assert vendor != ""
            assert confidence > 0
        else:
            # Fallback is tested elsewhere
            pass

    def test_mac_lookup_fallback_on_error(self) -> None:
        """Test fallback when mac-vendor-lookup raises error."""
        service = FingerprintingService()
        # Force fallback by setting _mac_lookup to None
        service._mac_lookup = None

        # Should get VMware from static map
        vendor, confidence = service._lookup_vendor("00:0C:29:11:22:33")

        assert vendor == "VMware"
        assert confidence == 0.5
