from unittest.mock import MagicMock

import pytest
from app.utils.mac_vendor import (
    _lookup,
    get_device_type_hint,
    get_mac_vendor,
    get_mac_vendor_with_confidence,
)


@pytest.fixture(autouse=True)
def reset_singleton():
    # Reset internal state
    _lookup._mac_lookup = None
    _lookup._initialized = False

    # Clear lru_cache
    get_mac_vendor.cache_clear()
    yield


def test_fallback_when_vendor_unknown():
    # Verify fallback if lib not present or fails
    # Force _mac_lookup to None
    _lookup._mac_lookup = None
    _lookup._initialized = True
    vendor = get_mac_vendor("00:11:22:33:44:55")
    assert vendor == "Unknown"


def test_mac_vendor_lookup_mocked():
    # Mocking the internal _lookup object's dependencies is easier since we can't easily control local imports without complex setup

    # Create a mock MacLookup object
    mock_lookup = MagicMock()
    mock_lookup.lookup.return_value = "Apple, Inc."

    # Inject it into singleton
    _lookup._mac_lookup = mock_lookup
    _lookup._initialized = True

    val = get_mac_vendor("AA:BB:CC:DD:EE:FF")
    assert val == "Apple, Inc."

    # Verify fallback on error
    mock_lookup.lookup.side_effect = KeyError("Not found")
    assert get_mac_vendor("11:22:33:44:55:66") == "Unknown"


def test_get_mac_vendor_with_confidence_success():
    mock_lookup = MagicMock()
    mock_lookup.lookup.return_value = "Dell"
    _lookup._mac_lookup = mock_lookup
    _lookup._initialized = True

    vendor, conf = get_mac_vendor_with_confidence("00:00:00:00:00:00")
    assert vendor == "Dell"
    assert conf == 0.9


def test_get_mac_vendor_with_confidence_failure():
    _lookup._mac_lookup = None  # Not initialized/avail
    vendor, conf = get_mac_vendor_with_confidence("xx")
    assert vendor == "Unknown"
    assert conf == 0.0


def test_device_type_hint():
    assert get_device_type_hint("Cisco Systems") == "Network Equipment"
    assert get_device_type_hint("Apple, Inc.") == "Mobile Device"
    assert get_device_type_hint("Unknown Vendor") == "Unknown"
    assert get_device_type_hint("Raspberry Pi Foundation") == "IoT Device"
