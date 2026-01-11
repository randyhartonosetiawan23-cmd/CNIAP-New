from unittest.mock import patch

from app.utils.mac_vendor import (
    get_device_type_hint,
    get_mac_vendor,
    get_mac_vendor_with_confidence,
)


def test_device_type_hint():
    """Test device type inference logic."""
    assert get_device_type_hint("Cisco Systems") == "Network Equipment"
    assert get_device_type_hint("Juniper Networks") == "Network Equipment"
    assert get_device_type_hint("Apple, Inc.") == "Mobile Device"
    assert get_device_type_hint("Samsung Electronics") == "Mobile Device"
    assert get_device_type_hint("Dell Inc") == "Computer"
    assert get_device_type_hint("Intel Corporate") == "Computer"
    assert get_device_type_hint("Espressif Inc") == "IoT Device"
    assert get_device_type_hint("Unknown Vendor") == "Unknown"


@patch("app.utils.mac_vendor._lookup")
def test_get_mac_vendor(mock_lookup):
    """Test MAC vendor lookup via singleton."""
    mock_lookup.lookup.return_value = "Test Vendor"

    vendor = get_mac_vendor("00:11:22:33:44:55")
    assert vendor == "Test Vendor"
    mock_lookup.lookup.assert_called_with("00:11:22:33:44:55")


@patch("app.utils.mac_vendor._lookup")
def test_get_mac_vendor_confidence(mock_lookup):
    """Test MAC vendor lookup with confidence."""
    mock_lookup.lookup_with_confidence.return_value = ("Test Vendor", 0.9)

    vendor, conf = get_mac_vendor_with_confidence("AA:BB:CC:DD:EE:FF")
    assert vendor == "Test Vendor"
    assert conf == 0.9
    mock_lookup.lookup_with_confidence.assert_called_with("AA:BB:CC:DD:EE:FF")
