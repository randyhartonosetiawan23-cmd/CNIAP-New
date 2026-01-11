"""
Device Classifier Service - Campus NMS vNext.

Classifies devices based on MAC OUI (Organizationally Unique Identifier).
Provides device type hints (Mobile, Desktop, IoT, Network) for policy evaluation.

Standards:
- IEEE 802.1 MAC Address format
- OWASP ASVS V4.1 (Access Control)
"""

from __future__ import annotations

from dataclasses import dataclass
from enum import Enum
from functools import lru_cache
from typing import Any

from structlog import get_logger

logger = get_logger("service.device_classifier")


# ==============================================================================
# DEVICE TYPES
# ==============================================================================


class DeviceType(str, Enum):
    """Device type classification for policy matching."""

    MOBILE = "mobile"  # Smartphones, tablets
    DESKTOP = "desktop"  # Laptops, workstations
    NETWORK = "network"  # Routers, switches, APs
    IOT = "iot"  # Smart devices, sensors
    GAMING = "gaming"  # Consoles, gaming devices
    PRINTER = "printer"  # Printers, scanners
    CAMERA = "camera"  # Security cameras, CCTV, IP cameras
    APPLIANCE = "appliance"  # Smart home appliances (TV, AC, Fridge)
    UNKNOWN = "unknown"  # Unclassified


@dataclass
class DeviceInfo:
    """Device classification result."""

    device_type: DeviceType
    vendor: str
    confidence: float  # 0.0 - 1.0
    details: dict[str, Any] | None = None


# ==============================================================================
# MAC VENDOR DATABASE (Common OUIs)
# ==============================================================================

# OUI Prefix -> (Vendor Name, Device Type, Confidence)
# Using first 3 bytes (6 hex chars) of MAC address
MAC_VENDOR_DB: dict[str, tuple[str, DeviceType, float]] = {
    # Apple Devices
    "00:1C:B3": ("Apple", DeviceType.MOBILE, 0.9),
    "00:21:E9": ("Apple", DeviceType.MOBILE, 0.9),
    "00:22:41": ("Apple", DeviceType.MOBILE, 0.9),
    "00:23:32": ("Apple", DeviceType.MOBILE, 0.9),
    "00:24:36": ("Apple", DeviceType.MOBILE, 0.9),
    "00:25:00": ("Apple", DeviceType.MOBILE, 0.9),
    "00:25:BC": ("Apple", DeviceType.MOBILE, 0.9),
    "00:26:08": ("Apple", DeviceType.MOBILE, 0.9),
    "00:26:B0": ("Apple", DeviceType.MOBILE, 0.9),
    "00:26:BB": ("Apple", DeviceType.MOBILE, 0.9),
    "3C:06:30": ("Apple", DeviceType.MOBILE, 0.9),
    "44:D8:84": ("Apple", DeviceType.MOBILE, 0.9),
    "5C:F9:38": ("Apple", DeviceType.MOBILE, 0.9),
    "70:DE:E2": ("Apple", DeviceType.MOBILE, 0.9),
    "8C:2D:AA": ("Apple", DeviceType.MOBILE, 0.9),
    "A4:83:E7": ("Apple", DeviceType.MOBILE, 0.9),
    "BC:52:B7": ("Apple", DeviceType.MOBILE, 0.9),
    "F0:D1:A9": ("Apple", DeviceType.MOBILE, 0.9),
    # Samsung
    "00:12:FB": ("Samsung", DeviceType.MOBILE, 0.85),
    "00:1A:8A": ("Samsung", DeviceType.MOBILE, 0.85),
    "00:1D:F6": ("Samsung", DeviceType.MOBILE, 0.85),
    "00:21:4C": ("Samsung", DeviceType.MOBILE, 0.85),
    "00:24:54": ("Samsung", DeviceType.MOBILE, 0.85),
    "00:26:37": ("Samsung", DeviceType.MOBILE, 0.85),
    "08:08:C2": ("Samsung", DeviceType.MOBILE, 0.85),
    "10:D5:42": ("Samsung", DeviceType.MOBILE, 0.85),
    "24:4B:81": ("Samsung", DeviceType.MOBILE, 0.85),
    "30:CD:A7": ("Samsung", DeviceType.MOBILE, 0.85),
    "5C:0A:5B": ("Samsung", DeviceType.MOBILE, 0.85),
    "78:BD:BC": ("Samsung", DeviceType.MOBILE, 0.85),
    "84:25:DB": ("Samsung", DeviceType.MOBILE, 0.85),
    "AC:5F:3E": ("Samsung", DeviceType.MOBILE, 0.85),
    "C4:57:6E": ("Samsung", DeviceType.MOBILE, 0.85),
    "E4:7C:F9": ("Samsung", DeviceType.MOBILE, 0.85),
    "F4:09:D8": ("Samsung", DeviceType.MOBILE, 0.85),
    # Xiaomi
    "00:9E:C8": ("Xiaomi", DeviceType.MOBILE, 0.85),
    "0C:1D:AF": ("Xiaomi", DeviceType.MOBILE, 0.85),
    "14:F6:5A": ("Xiaomi", DeviceType.MOBILE, 0.85),
    "28:6C:07": ("Xiaomi", DeviceType.MOBILE, 0.85),
    "34:CE:00": ("Xiaomi", DeviceType.MOBILE, 0.85),
    "58:44:98": ("Xiaomi", DeviceType.MOBILE, 0.85),
    "64:B4:73": ("Xiaomi", DeviceType.MOBILE, 0.85),
    "7C:1C:4E": ("Xiaomi", DeviceType.MOBILE, 0.85),
    "8C:BE:BE": ("Xiaomi", DeviceType.MOBILE, 0.85),
    "AC:C1:EE": ("Xiaomi", DeviceType.MOBILE, 0.85),
    "C4:6A:B7": ("Xiaomi", DeviceType.MOBILE, 0.85),
    "F8:A4:5F": ("Xiaomi", DeviceType.MOBILE, 0.85),
    # OPPO/Realme/OnePlus
    "2C:5B:B8": ("OPPO", DeviceType.MOBILE, 0.85),
    "3C:CD:5D": ("OPPO", DeviceType.MOBILE, 0.85),
    "64:A2:F9": ("OPPO", DeviceType.MOBILE, 0.85),
    "9C:2E:A1": ("OPPO", DeviceType.MOBILE, 0.85),
    "C4:7D:CC": ("OPPO", DeviceType.MOBILE, 0.85),
    "E8:5B:5B": ("OPPO", DeviceType.MOBILE, 0.85),
    # Vivo
    "4C:54:99": ("Vivo", DeviceType.MOBILE, 0.85),
    "74:45:CE": ("Vivo", DeviceType.MOBILE, 0.85),
    "A4:3D:78": ("Vivo", DeviceType.MOBILE, 0.85),
    "C0:D3:C0": ("Vivo", DeviceType.MOBILE, 0.85),
    # Huawei
    "00:18:82": ("Huawei", DeviceType.MOBILE, 0.85),
    "00:1E:10": ("Huawei", DeviceType.MOBILE, 0.85),
    "00:25:68": ("Huawei", DeviceType.MOBILE, 0.85),
    "00:25:9E": ("Huawei", DeviceType.MOBILE, 0.85),
    "00:46:4B": ("Huawei", DeviceType.MOBILE, 0.85),
    "04:BD:70": ("Huawei", DeviceType.MOBILE, 0.85),
    "10:47:80": ("Huawei", DeviceType.MOBILE, 0.85),
    "20:08:ED": ("Huawei", DeviceType.MOBILE, 0.85),
    "30:D1:7E": ("Huawei", DeviceType.MOBILE, 0.85),
    "48:DB:50": ("Huawei", DeviceType.MOBILE, 0.85),
    "5C:09:79": ("Huawei", DeviceType.MOBILE, 0.85),
    "70:72:3C": ("Huawei", DeviceType.MOBILE, 0.85),
    "88:53:D4": ("Huawei", DeviceType.MOBILE, 0.85),
    "AC:61:EA": ("Huawei", DeviceType.MOBILE, 0.85),
    "CC:96:A0": ("Huawei", DeviceType.MOBILE, 0.85),
    "E0:24:7F": ("Huawei", DeviceType.MOBILE, 0.85),
    "F4:9F:F3": ("Huawei", DeviceType.MOBILE, 0.85),
    # Intel (Desktops/Laptops)
    "00:02:B3": ("Intel", DeviceType.DESKTOP, 0.85),
    "00:03:47": ("Intel", DeviceType.DESKTOP, 0.85),
    "00:0E:35": ("Intel", DeviceType.DESKTOP, 0.85),
    "00:13:02": ("Intel", DeviceType.DESKTOP, 0.85),
    "00:13:20": ("Intel", DeviceType.DESKTOP, 0.85),
    "00:1B:21": ("Intel", DeviceType.DESKTOP, 0.85),
    "00:1C:C0": ("Intel", DeviceType.DESKTOP, 0.85),
    "00:1D:E0": ("Intel", DeviceType.DESKTOP, 0.85),
    "00:21:5C": ("Intel", DeviceType.DESKTOP, 0.85),
    "00:22:FA": ("Intel", DeviceType.DESKTOP, 0.85),
    "00:24:D6": ("Intel", DeviceType.DESKTOP, 0.85),
    "00:26:C6": ("Intel", DeviceType.DESKTOP, 0.85),
    "4C:79:6E": ("Intel", DeviceType.DESKTOP, 0.85),
    "5C:87:9C": ("Intel", DeviceType.DESKTOP, 0.85),
    "8C:16:45": ("Intel", DeviceType.DESKTOP, 0.85),
    "94:65:9C": ("Intel", DeviceType.DESKTOP, 0.85),
    "AC:7B:A1": ("Intel", DeviceType.DESKTOP, 0.85),
    "D4:3B:04": ("Intel", DeviceType.DESKTOP, 0.85),
    "E8:B1:FC": ("Intel", DeviceType.DESKTOP, 0.85),
    # Dell
    "00:06:5B": ("Dell", DeviceType.DESKTOP, 0.9),
    "00:08:74": ("Dell", DeviceType.DESKTOP, 0.9),
    "00:0D:56": ("Dell", DeviceType.DESKTOP, 0.9),
    "00:14:22": ("Dell", DeviceType.DESKTOP, 0.9),
    "00:18:8B": ("Dell", DeviceType.DESKTOP, 0.9),
    "00:1E:4F": ("Dell", DeviceType.DESKTOP, 0.9),
    "00:21:9B": ("Dell", DeviceType.DESKTOP, 0.9),
    "00:24:E8": ("Dell", DeviceType.DESKTOP, 0.9),
    "14:18:77": ("Dell", DeviceType.DESKTOP, 0.9),
    "24:B6:FD": ("Dell", DeviceType.DESKTOP, 0.9),
    "44:A8:42": ("Dell", DeviceType.DESKTOP, 0.9),
    "5C:26:0A": ("Dell", DeviceType.DESKTOP, 0.9),
    "74:86:7A": ("Dell", DeviceType.DESKTOP, 0.9),
    "B0:83:FE": ("Dell", DeviceType.DESKTOP, 0.9),
    "D4:81:D7": ("Dell", DeviceType.DESKTOP, 0.9),
    # HP
    "00:0B:CD": ("HP", DeviceType.DESKTOP, 0.85),
    "00:14:38": ("HP", DeviceType.DESKTOP, 0.85),
    "00:17:A4": ("HP", DeviceType.DESKTOP, 0.85),
    "00:1A:4B": ("HP", DeviceType.DESKTOP, 0.85),
    "00:1E:0B": ("HP", DeviceType.DESKTOP, 0.85),
    "00:21:5A": ("HP", DeviceType.DESKTOP, 0.85),
    "00:24:81": ("HP", DeviceType.DESKTOP, 0.85),
    "00:25:B3": ("HP", DeviceType.DESKTOP, 0.85),
    "18:A9:05": ("HP", DeviceType.DESKTOP, 0.85),
    "28:80:23": ("HP", DeviceType.DESKTOP, 0.85),
    "38:63:BB": ("HP", DeviceType.DESKTOP, 0.85),
    "58:20:B1": ("HP", DeviceType.DESKTOP, 0.85),
    "80:C1:6E": ("HP", DeviceType.DESKTOP, 0.85),
    "98:E7:F4": ("HP", DeviceType.DESKTOP, 0.85),
    "B4:B5:2F": ("HP", DeviceType.DESKTOP, 0.85),
    "D4:85:64": ("HP", DeviceType.DESKTOP, 0.85),
    # Lenovo
    "00:06:1B": ("Lenovo", DeviceType.DESKTOP, 0.85),
    "00:0A:E4": ("Lenovo", DeviceType.DESKTOP, 0.85),
    "00:12:FE": ("Lenovo", DeviceType.DESKTOP, 0.85),
    "00:16:D4": ("Lenovo", DeviceType.DESKTOP, 0.85),
    "00:1A:6B": ("Lenovo", DeviceType.DESKTOP, 0.85),
    "00:1E:4C": ("Lenovo", DeviceType.DESKTOP, 0.85),
    "00:22:AA": ("Lenovo", DeviceType.DESKTOP, 0.85),
    "28:D2:44": ("Lenovo", DeviceType.DESKTOP, 0.85),
    "54:EE:75": ("Lenovo", DeviceType.DESKTOP, 0.85),
    "70:77:81": ("Lenovo", DeviceType.DESKTOP, 0.85),
    "98:FA:9B": ("Lenovo", DeviceType.DESKTOP, 0.85),
    "B8:70:F4": ("Lenovo", DeviceType.DESKTOP, 0.85),
    "D0:57:7B": ("Lenovo", DeviceType.DESKTOP, 0.85),
    "E8:2A:EA": ("Lenovo", DeviceType.DESKTOP, 0.85),
    # ASUS
    "00:0C:6E": ("ASUS", DeviceType.DESKTOP, 0.8),
    "00:11:2F": ("ASUS", DeviceType.DESKTOP, 0.8),
    "00:15:F2": ("ASUS", DeviceType.DESKTOP, 0.8),
    "00:1A:92": ("ASUS", DeviceType.DESKTOP, 0.8),
    "00:1D:60": ("ASUS", DeviceType.DESKTOP, 0.8),
    "00:1F:C6": ("ASUS", DeviceType.DESKTOP, 0.8),
    "00:22:15": ("ASUS", DeviceType.DESKTOP, 0.8),
    "00:26:18": ("ASUS", DeviceType.DESKTOP, 0.8),
    "04:92:26": ("ASUS", DeviceType.DESKTOP, 0.8),
    "2C:4D:54": ("ASUS", DeviceType.DESKTOP, 0.8),
    "54:04:A6": ("ASUS", DeviceType.DESKTOP, 0.8),
    "74:D0:2B": ("ASUS", DeviceType.DESKTOP, 0.8),
    "90:E6:BA": ("ASUS", DeviceType.DESKTOP, 0.8),
    "AC:9E:17": ("ASUS", DeviceType.DESKTOP, 0.8),
    "BC:EE:7B": ("ASUS", DeviceType.DESKTOP, 0.8),
    # Mikrotik (Network)
    "00:0C:42": ("Mikrotik", DeviceType.NETWORK, 0.95),
    "2C:C8:1B": ("Mikrotik", DeviceType.NETWORK, 0.95),
    "4C:5E:0C": ("Mikrotik", DeviceType.NETWORK, 0.95),
    "64:D1:54": ("Mikrotik", DeviceType.NETWORK, 0.95),
    "74:4D:28": ("Mikrotik", DeviceType.NETWORK, 0.95),
    "B8:69:F4": ("Mikrotik", DeviceType.NETWORK, 0.95),
    "C4:AD:34": ("Mikrotik", DeviceType.NETWORK, 0.95),
    "CC:2D:E0": ("Mikrotik", DeviceType.NETWORK, 0.95),
    "D4:01:C3": ("Mikrotik", DeviceType.NETWORK, 0.95),
    "DC:2C:6E": ("Mikrotik", DeviceType.NETWORK, 0.95),
    "E4:8D:8C": ("Mikrotik", DeviceType.NETWORK, 0.95),
    # Cisco
    "00:00:0C": ("Cisco", DeviceType.NETWORK, 0.95),
    "00:01:42": ("Cisco", DeviceType.NETWORK, 0.95),
    "00:01:64": ("Cisco", DeviceType.NETWORK, 0.95),
    "00:02:16": ("Cisco", DeviceType.NETWORK, 0.95),
    "00:03:6B": ("Cisco", DeviceType.NETWORK, 0.95),
    "00:04:9A": ("Cisco", DeviceType.NETWORK, 0.95),
    "00:04:DD": ("Cisco", DeviceType.NETWORK, 0.95),
    "00:05:32": ("Cisco", DeviceType.NETWORK, 0.95),
    "00:0D:65": ("Cisco", DeviceType.NETWORK, 0.95),
    "00:12:D9": ("Cisco", DeviceType.NETWORK, 0.95),
    "00:16:C8": ("Cisco", DeviceType.NETWORK, 0.95),
    "00:1A:2F": ("Cisco", DeviceType.NETWORK, 0.95),
    "00:1B:53": ("Cisco", DeviceType.NETWORK, 0.95),
    "00:1E:BD": ("Cisco", DeviceType.NETWORK, 0.95),
    "00:21:1C": ("Cisco", DeviceType.NETWORK, 0.95),
    "00:22:BD": ("Cisco", DeviceType.NETWORK, 0.95),
    "00:24:14": ("Cisco", DeviceType.NETWORK, 0.95),
    "00:25:45": ("Cisco", DeviceType.NETWORK, 0.95),
    # Ubiquiti
    "00:15:6D": ("Ubiquiti", DeviceType.NETWORK, 0.95),
    "00:27:22": ("Ubiquiti", DeviceType.NETWORK, 0.95),
    "04:18:D6": ("Ubiquiti", DeviceType.NETWORK, 0.95),
    "18:E8:29": ("Ubiquiti", DeviceType.NETWORK, 0.95),
    "24:5A:4C": ("Ubiquiti", DeviceType.NETWORK, 0.95),
    "68:72:51": ("Ubiquiti", DeviceType.NETWORK, 0.95),
    "74:83:C2": ("Ubiquiti", DeviceType.NETWORK, 0.95),
    "80:2A:A8": ("Ubiquiti", DeviceType.NETWORK, 0.95),
    "DC:9F:DB": ("Ubiquiti", DeviceType.NETWORK, 0.95),
    "F4:92:BF": ("Ubiquiti", DeviceType.NETWORK, 0.95),
    "FC:EC:DA": ("Ubiquiti", DeviceType.NETWORK, 0.95),
    # TP-Link
    "00:31:92": ("TP-Link", DeviceType.NETWORK, 0.9),
    "14:CC:20": ("TP-Link", DeviceType.NETWORK, 0.9),
    "18:A6:F7": ("TP-Link", DeviceType.NETWORK, 0.9),
    "30:B5:C2": ("TP-Link", DeviceType.NETWORK, 0.9),
    "50:C7:BF": ("TP-Link", DeviceType.NETWORK, 0.9),
    "54:C8:0F": ("TP-Link", DeviceType.NETWORK, 0.9),
    "60:E3:27": ("TP-Link", DeviceType.NETWORK, 0.9),
    "64:66:B3": ("TP-Link", DeviceType.NETWORK, 0.9),
    "68:FF:7B": ("TP-Link", DeviceType.NETWORK, 0.9),
    "78:A3:51": ("TP-Link", DeviceType.NETWORK, 0.9),
    "94:D9:B3": ("TP-Link", DeviceType.NETWORK, 0.9),
    "A0:F3:C1": ("TP-Link", DeviceType.NETWORK, 0.9),
    "AC:84:C6": ("TP-Link", DeviceType.NETWORK, 0.9),
    "C0:4A:00": ("TP-Link", DeviceType.NETWORK, 0.9),
    "E8:DE:27": ("TP-Link", DeviceType.NETWORK, 0.9),
    "F0:F3:36": ("TP-Link", DeviceType.NETWORK, 0.9),
    # Sony PlayStation (Gaming)
    "00:04:1F": ("Sony", DeviceType.GAMING, 0.9),
    "00:13:15": ("Sony", DeviceType.GAMING, 0.9),
    "00:15:C1": ("Sony", DeviceType.GAMING, 0.9),
    "00:19:C5": ("Sony", DeviceType.GAMING, 0.9),
    "00:1C:12": ("Sony", DeviceType.GAMING, 0.9),
    # "00:1D:D8": ("Sony", DeviceType.GAMING, 0.9),
    "00:1F:A7": ("Sony", DeviceType.GAMING, 0.9),
    "00:22:43": ("Sony", DeviceType.GAMING, 0.9),
    "00:24:8D": ("Sony", DeviceType.GAMING, 0.9),
    "28:0D:FC": ("Sony", DeviceType.GAMING, 0.9),
    "70:9E:29": ("Sony", DeviceType.GAMING, 0.9),
    "9C:D6:43": ("Sony", DeviceType.GAMING, 0.9),
    "F8:D0:AC": ("Sony", DeviceType.GAMING, 0.9),
    # Nintendo
    "00:09:BF": ("Nintendo", DeviceType.GAMING, 0.95),
    "00:16:56": ("Nintendo", DeviceType.GAMING, 0.95),
    "00:17:AB": ("Nintendo", DeviceType.GAMING, 0.95),
    "00:19:1D": ("Nintendo", DeviceType.GAMING, 0.95),
    "00:19:FD": ("Nintendo", DeviceType.GAMING, 0.95),
    "00:1A:E9": ("Nintendo", DeviceType.GAMING, 0.95),
    "00:1B:7A": ("Nintendo", DeviceType.GAMING, 0.95),
    "00:1C:BE": ("Nintendo", DeviceType.GAMING, 0.95),
    "00:1D:BC": ("Nintendo", DeviceType.GAMING, 0.95),
    "00:1E:35": ("Nintendo", DeviceType.GAMING, 0.95),
    "00:1F:32": ("Nintendo", DeviceType.GAMING, 0.95),
    "00:21:47": ("Nintendo", DeviceType.GAMING, 0.95),
    "00:22:4C": ("Nintendo", DeviceType.GAMING, 0.95),
    "00:22:D7": ("Nintendo", DeviceType.GAMING, 0.95),
    "00:23:CC": ("Nintendo", DeviceType.GAMING, 0.95),
    "00:24:44": ("Nintendo", DeviceType.GAMING, 0.95),
    "00:24:F3": ("Nintendo", DeviceType.GAMING, 0.95),
    "00:25:A0": ("Nintendo", DeviceType.GAMING, 0.95),
    "2C:10:C1": ("Nintendo", DeviceType.GAMING, 0.95),
    "7C:BB:8A": ("Nintendo", DeviceType.GAMING, 0.95),
    "8C:CD:E8": ("Nintendo", DeviceType.GAMING, 0.95),
    "98:B6:E9": ("Nintendo", DeviceType.GAMING, 0.95),
    # Xbox/Microsoft
    "00:12:5A": ("Microsoft", DeviceType.GAMING, 0.85),
    "00:17:FA": ("Microsoft", DeviceType.GAMING, 0.85),
    "00:1D:D8": ("Microsoft", DeviceType.GAMING, 0.85),
    "00:22:48": ("Microsoft", DeviceType.GAMING, 0.85),
    "00:25:AE": ("Microsoft", DeviceType.GAMING, 0.85),
    "28:18:78": ("Microsoft", DeviceType.GAMING, 0.85),
    "60:45:BD": ("Microsoft", DeviceType.GAMING, 0.85),
    "7C:1E:52": ("Microsoft", DeviceType.GAMING, 0.85),
    "C8:3F:26": ("Microsoft", DeviceType.GAMING, 0.85),
    # HP/Canon Printers
    # "00:00:48": ("Canon", DeviceType.PRINTER, 0.95),
    "00:00:85": ("Canon", DeviceType.PRINTER, 0.95),
    "00:1E:8F": ("Canon", DeviceType.PRINTER, 0.95),
    "10:4A:7D": ("Canon", DeviceType.PRINTER, 0.95),
    "18:0C:AC": ("Canon", DeviceType.PRINTER, 0.95),
    "3C:A9:F4": ("Canon", DeviceType.PRINTER, 0.95),
    "80:92:9F": ("Canon", DeviceType.PRINTER, 0.95),
    "84:25:3F": ("Canon", DeviceType.PRINTER, 0.95),
    "A0:E4:CB": ("Canon", DeviceType.PRINTER, 0.95),
    # Epson
    "00:00:48": ("Epson", DeviceType.PRINTER, 0.95),
    "00:1B:B3": ("Epson", DeviceType.PRINTER, 0.95),
    "00:26:AB": ("Epson", DeviceType.PRINTER, 0.95),
    "44:D2:44": ("Epson", DeviceType.PRINTER, 0.95),
    "64:EB:8C": ("Epson", DeviceType.PRINTER, 0.95),
    "88:12:4E": ("Epson", DeviceType.PRINTER, 0.95),
    "B0:E8:92": ("Epson", DeviceType.PRINTER, 0.95),
    # ESP8266/ESP32 (IoT)
    "18:FE:34": ("Espressif", DeviceType.IOT, 0.95),
    "24:0A:C4": ("Espressif", DeviceType.IOT, 0.95),
    "24:62:AB": ("Espressif", DeviceType.IOT, 0.95),
    "2C:3A:E8": ("Espressif", DeviceType.IOT, 0.95),
    "30:AE:A4": ("Espressif", DeviceType.IOT, 0.95),
    "3C:71:BF": ("Espressif", DeviceType.IOT, 0.95),
    "48:3F:DA": ("Espressif", DeviceType.IOT, 0.95),
    "5C:CF:7F": ("Espressif", DeviceType.IOT, 0.95),
    # "60:01:94": ("Espressif", DeviceType.IOT, 0.95),
    "68:C6:3A": ("Espressif", DeviceType.IOT, 0.95),
    "80:7D:3A": ("Espressif", DeviceType.IOT, 0.95),
    "84:CC:A8": ("Espressif", DeviceType.IOT, 0.95),
    "A0:20:A6": ("Espressif", DeviceType.IOT, 0.95),
    "A4:CF:12": ("Espressif", DeviceType.IOT, 0.95),
    "AC:D0:74": ("Espressif", DeviceType.IOT, 0.95),
    "B4:E6:2D": ("Espressif", DeviceType.IOT, 0.95),
    # "BC:DD:C2": ("Espressif", DeviceType.IOT, 0.95),
    "C4:4F:33": ("Espressif", DeviceType.IOT, 0.95),
    "CC:50:E3": ("Espressif", DeviceType.IOT, 0.95),
    "D8:F1:5B": ("Espressif", DeviceType.IOT, 0.95),
    "DC:4F:22": ("Espressif", DeviceType.IOT, 0.95),
    "EC:FA:BC": ("Espressif", DeviceType.IOT, 0.95),
    # Raspberry Pi (IoT)
    "B8:27:EB": ("Raspberry Pi", DeviceType.IOT, 0.95),
    "DC:A6:32": ("Raspberry Pi", DeviceType.IOT, 0.95),
    "E4:5F:01": ("Raspberry Pi", DeviceType.IOT, 0.95),
    # Tuya/Smart Home (IoT)
    "10:D5:61": ("Tuya", DeviceType.IOT, 0.9),
    "2C:F4:32": ("Tuya", DeviceType.IOT, 0.9),
    "60:01:94": ("Tuya", DeviceType.IOT, 0.9),
    "7C:F6:66": ("Tuya", DeviceType.IOT, 0.9),
    "84:E3:42": ("Tuya", DeviceType.IOT, 0.9),
    "A8:48:FA": ("Tuya", DeviceType.IOT, 0.9),
    "BC:DD:C2": ("Tuya", DeviceType.IOT, 0.9),
    "D8:1F:12": ("Tuya", DeviceType.IOT, 0.9),
    # =========================================================================
    # EXPANDED OUI DATABASE (2026-01-02)
    # =========================================================================
    # Google/Pixel Devices (Note: 54:60:09 and F4:F5:D8 are Chromecast, see APPLIANCE)
    "3C:28:6D": ("Google", DeviceType.MOBILE, 0.9),
    "94:EB:2C": ("Google", DeviceType.MOBILE, 0.9),
    "F8:0F:F9": ("Google", DeviceType.MOBILE, 0.9),
    "00:1A:11": ("Google", DeviceType.MOBILE, 0.9),
    "1C:F2:9A": ("Google", DeviceType.MOBILE, 0.9),
    "58:CB:52": ("Google", DeviceType.MOBILE, 0.9),
    # OnePlus
    "C0:EE:FB": ("OnePlus", DeviceType.MOBILE, 0.9),
    "64:A2:00": ("OnePlus", DeviceType.MOBILE, 0.9),
    "94:65:2D": ("OnePlus", DeviceType.MOBILE, 0.9),
    "C4:4B:D1": ("OnePlus", DeviceType.MOBILE, 0.9),
    # Realme
    "8C:FE:74": ("Realme", DeviceType.MOBILE, 0.85),
    "48:8A:D2": ("Realme", DeviceType.MOBILE, 0.85),
    "E4:AA:EC": ("Realme", DeviceType.MOBILE, 0.85),
    # Infinix/Tecno (Popular in Indonesia)
    "10:68:3F": ("Infinix", DeviceType.MOBILE, 0.85),
    "78:02:F8": ("Infinix", DeviceType.MOBILE, 0.85),
    "40:45:DA": ("Tecno", DeviceType.MOBILE, 0.85),
    "A4:50:46": ("Tecno", DeviceType.MOBILE, 0.85),
    # Nokia/HMD
    "A0:28:ED": ("Nokia", DeviceType.MOBILE, 0.85),
    "9C:4F:DA": ("Nokia", DeviceType.MOBILE, 0.85),
    # Motorola
    "00:0C:E5": ("Motorola", DeviceType.MOBILE, 0.85),
    "00:12:C9": ("Motorola", DeviceType.MOBILE, 0.85),
    "00:14:9A": ("Motorola", DeviceType.MOBILE, 0.85),
    "00:17:EE": ("Motorola", DeviceType.MOBILE, 0.85),
    "00:1A:66": ("Motorola", DeviceType.MOBILE, 0.85),
    "00:1C:C1": ("Motorola", DeviceType.MOBILE, 0.85),
    "44:80:EB": ("Motorola", DeviceType.MOBILE, 0.85),
    "E8:B4:C8": ("Motorola", DeviceType.MOBILE, 0.85),
    # LG
    "00:1E:75": ("LG", DeviceType.MOBILE, 0.85),
    "00:21:FB": ("LG", DeviceType.MOBILE, 0.85),
    "00:22:A9": ("LG", DeviceType.MOBILE, 0.85),
    "00:24:83": ("LG", DeviceType.MOBILE, 0.85),
    "00:25:E5": ("LG", DeviceType.MOBILE, 0.85),
    "00:26:E2": ("LG", DeviceType.MOBILE, 0.85),
    "20:21:A5": ("LG", DeviceType.MOBILE, 0.85),
    "34:FC:EF": ("LG", DeviceType.MOBILE, 0.85),
    "40:B0:FA": ("LG", DeviceType.MOBILE, 0.85),
    "58:A2:B5": ("LG", DeviceType.MOBILE, 0.85),
    "88:C9:D0": ("LG", DeviceType.MOBILE, 0.85),
    # =========================================================================
    # NETWORK EQUIPMENT (Enterprise)
    # =========================================================================
    # Aruba/HPE
    "00:0B:86": ("Aruba", DeviceType.NETWORK, 0.95),
    "00:1A:1E": ("Aruba", DeviceType.NETWORK, 0.95),
    "00:24:6C": ("Aruba", DeviceType.NETWORK, 0.95),
    "04:BD:88": ("Aruba", DeviceType.NETWORK, 0.95),
    "18:64:72": ("Aruba", DeviceType.NETWORK, 0.95),
    "24:DE:C6": ("Aruba", DeviceType.NETWORK, 0.95),
    "6C:F3:7F": ("Aruba", DeviceType.NETWORK, 0.95),
    "94:B4:0F": ("Aruba", DeviceType.NETWORK, 0.95),
    "9C:1C:12": ("Aruba", DeviceType.NETWORK, 0.95),
    "AC:A3:1E": ("Aruba", DeviceType.NETWORK, 0.95),
    "D8:C7:C8": ("Aruba", DeviceType.NETWORK, 0.95),
    # Juniper Networks
    "00:05:85": ("Juniper", DeviceType.NETWORK, 0.95),
    "00:10:DB": ("Juniper", DeviceType.NETWORK, 0.95),
    "00:12:1E": ("Juniper", DeviceType.NETWORK, 0.95),
    "00:14:F6": ("Juniper", DeviceType.NETWORK, 0.95),
    "00:17:CB": ("Juniper", DeviceType.NETWORK, 0.95),
    "00:19:E2": ("Juniper", DeviceType.NETWORK, 0.95),
    "00:1D:B5": ("Juniper", DeviceType.NETWORK, 0.95),
    "00:21:59": ("Juniper", DeviceType.NETWORK, 0.95),
    "00:22:83": ("Juniper", DeviceType.NETWORK, 0.95),
    "00:23:9C": ("Juniper", DeviceType.NETWORK, 0.95),
    "00:24:DC": ("Juniper", DeviceType.NETWORK, 0.95),
    "00:26:88": ("Juniper", DeviceType.NETWORK, 0.95),
    "2C:21:72": ("Juniper", DeviceType.NETWORK, 0.95),
    "3C:61:04": ("Juniper", DeviceType.NETWORK, 0.95),
    "44:F4:77": ("Juniper", DeviceType.NETWORK, 0.95),
    "54:1E:56": ("Juniper", DeviceType.NETWORK, 0.95),
    "78:FE:3D": ("Juniper", DeviceType.NETWORK, 0.95),
    "80:71:1F": ("Juniper", DeviceType.NETWORK, 0.95),
    "84:18:88": ("Juniper", DeviceType.NETWORK, 0.95),
    "84:B5:9C": ("Juniper", DeviceType.NETWORK, 0.95),
    "88:E0:F3": ("Juniper", DeviceType.NETWORK, 0.95),
    "9C:CC:83": ("Juniper", DeviceType.NETWORK, 0.95),
    "B0:A8:6E": ("Juniper", DeviceType.NETWORK, 0.95),
    "CC:E1:7F": ("Juniper", DeviceType.NETWORK, 0.95),
    "F0:1C:2D": ("Juniper", DeviceType.NETWORK, 0.95),
    "F4:A7:39": ("Juniper", DeviceType.NETWORK, 0.95),
    "F4:CC:55": ("Juniper", DeviceType.NETWORK, 0.95),
    # Fortinet
    "00:09:0F": ("Fortinet", DeviceType.NETWORK, 0.95),
    "08:5B:0E": ("Fortinet", DeviceType.NETWORK, 0.95),
    "70:4C:A5": ("Fortinet", DeviceType.NETWORK, 0.95),
    "90:6C:AC": ("Fortinet", DeviceType.NETWORK, 0.95),
    # Palo Alto Networks
    "00:1B:17": ("PaloAlto", DeviceType.NETWORK, 0.95),
    "00:86:9C": ("PaloAlto", DeviceType.NETWORK, 0.95),
    "08:66:1F": ("PaloAlto", DeviceType.NETWORK, 0.95),
    "B4:0C:25": ("PaloAlto", DeviceType.NETWORK, 0.95),
    # Ruckus Wireless
    "00:22:7F": ("Ruckus", DeviceType.NETWORK, 0.95),
    "00:25:C4": ("Ruckus", DeviceType.NETWORK, 0.95),
    "58:B6:33": ("Ruckus", DeviceType.NETWORK, 0.95),
    "74:91:1A": ("Ruckus", DeviceType.NETWORK, 0.95),
    "84:18:3A": ("Ruckus", DeviceType.NETWORK, 0.95),
    "AC:67:06": ("Ruckus", DeviceType.NETWORK, 0.95),
    "C4:10:8A": ("Ruckus", DeviceType.NETWORK, 0.95),
    "EC:8C:A2": ("Ruckus", DeviceType.NETWORK, 0.95),
    # Extreme Networks
    "00:01:30": ("Extreme", DeviceType.NETWORK, 0.95),
    "00:04:96": ("Extreme", DeviceType.NETWORK, 0.95),
    "00:E0:2B": ("Extreme", DeviceType.NETWORK, 0.95),
    "5C:0E:8B": ("Extreme", DeviceType.NETWORK, 0.95),
    "B4:C7:99": ("Extreme", DeviceType.NETWORK, 0.95),
    "B8:50:01": ("Extreme", DeviceType.NETWORK, 0.95),
    # Allied Telesis
    "00:00:CD": ("AlliedTelesis", DeviceType.NETWORK, 0.95),
    "00:09:41": ("AlliedTelesis", DeviceType.NETWORK, 0.95),
    "00:15:77": ("AlliedTelesis", DeviceType.NETWORK, 0.95),
    "EC:CD:6D": ("AlliedTelesis", DeviceType.NETWORK, 0.95),
    # D-Link
    "00:05:5D": ("D-Link", DeviceType.NETWORK, 0.9),
    "00:0D:88": ("D-Link", DeviceType.NETWORK, 0.9),
    "00:11:95": ("D-Link", DeviceType.NETWORK, 0.9),
    "00:13:46": ("D-Link", DeviceType.NETWORK, 0.9),
    "00:15:E9": ("D-Link", DeviceType.NETWORK, 0.9),
    "00:17:9A": ("D-Link", DeviceType.NETWORK, 0.9),
    "00:19:5B": ("D-Link", DeviceType.NETWORK, 0.9),
    "00:1B:11": ("D-Link", DeviceType.NETWORK, 0.9),
    "00:1C:F0": ("D-Link", DeviceType.NETWORK, 0.9),
    "00:1E:58": ("D-Link", DeviceType.NETWORK, 0.9),
    "00:21:91": ("D-Link", DeviceType.NETWORK, 0.9),
    "00:22:B0": ("D-Link", DeviceType.NETWORK, 0.9),
    "00:24:01": ("D-Link", DeviceType.NETWORK, 0.9),
    "00:26:5A": ("D-Link", DeviceType.NETWORK, 0.9),
    "14:D6:4D": ("D-Link", DeviceType.NETWORK, 0.9),
    "1C:7E:E5": ("D-Link", DeviceType.NETWORK, 0.9),
    "28:10:7B": ("D-Link", DeviceType.NETWORK, 0.9),
    "34:08:04": ("D-Link", DeviceType.NETWORK, 0.9),
    "78:54:2E": ("D-Link", DeviceType.NETWORK, 0.9),
    "90:94:E4": ("D-Link", DeviceType.NETWORK, 0.9),
    "B8:A3:86": ("D-Link", DeviceType.NETWORK, 0.9),
    "C8:BE:19": ("D-Link", DeviceType.NETWORK, 0.9),
    "F0:7D:68": ("D-Link", DeviceType.NETWORK, 0.9),
    # Netgear
    "00:09:5B": ("Netgear", DeviceType.NETWORK, 0.9),
    "00:0F:B5": ("Netgear", DeviceType.NETWORK, 0.9),
    "00:14:6C": ("Netgear", DeviceType.NETWORK, 0.9),
    "00:18:4D": ("Netgear", DeviceType.NETWORK, 0.9),
    "00:1B:2F": ("Netgear", DeviceType.NETWORK, 0.9),
    "00:1E:2A": ("Netgear", DeviceType.NETWORK, 0.9),
    "00:1F:33": ("Netgear", DeviceType.NETWORK, 0.9),
    "00:22:3F": ("Netgear", DeviceType.NETWORK, 0.9),
    "00:24:B2": ("Netgear", DeviceType.NETWORK, 0.9),
    "00:26:F2": ("Netgear", DeviceType.NETWORK, 0.9),
    "20:0C:C8": ("Netgear", DeviceType.NETWORK, 0.9),
    "30:46:9A": ("Netgear", DeviceType.NETWORK, 0.9),
    "44:94:FC": ("Netgear", DeviceType.NETWORK, 0.9),
    "6C:B0:CE": ("Netgear", DeviceType.NETWORK, 0.9),
    "84:1B:5E": ("Netgear", DeviceType.NETWORK, 0.9),
    "9C:3D:CF": ("Netgear", DeviceType.NETWORK, 0.9),
    "A0:21:B7": ("Netgear", DeviceType.NETWORK, 0.9),
    "A4:2B:8C": ("Netgear", DeviceType.NETWORK, 0.9),
    "B0:7F:B9": ("Netgear", DeviceType.NETWORK, 0.9),
    "C0:3F:0E": ("Netgear", DeviceType.NETWORK, 0.9),
    "C4:3D:C7": ("Netgear", DeviceType.NETWORK, 0.9),
    "E0:91:F5": ("Netgear", DeviceType.NETWORK, 0.9),
    # =========================================================================
    # SECURITY CAMERAS / CCTV
    # =========================================================================
    # Hikvision
    "18:68:CB": ("Hikvision", DeviceType.CAMERA, 0.95),
    "28:57:BE": ("Hikvision", DeviceType.CAMERA, 0.95),
    "44:19:B6": ("Hikvision", DeviceType.CAMERA, 0.95),
    "54:C4:15": ("Hikvision", DeviceType.CAMERA, 0.95),
    "5C:F9:6A": ("Hikvision", DeviceType.CAMERA, 0.95),
    "64:A5:37": ("Hikvision", DeviceType.CAMERA, 0.95),
    "74:DA:EA": ("Hikvision", DeviceType.CAMERA, 0.95),
    "80:A2:48": ("Hikvision", DeviceType.CAMERA, 0.95),
    "C0:56:E3": ("Hikvision", DeviceType.CAMERA, 0.95),
    "C4:2F:90": ("Hikvision", DeviceType.CAMERA, 0.95),
    "E0:50:8B": ("Hikvision", DeviceType.CAMERA, 0.95),
    "EC:C3:B0": ("Hikvision", DeviceType.CAMERA, 0.95),
    # Dahua
    "14:A7:8B": ("Dahua", DeviceType.CAMERA, 0.95),
    "20:49:F6": ("Dahua", DeviceType.CAMERA, 0.95),
    "24:3B:2D": ("Dahua", DeviceType.CAMERA, 0.95),
    "3C:EF:8C": ("Dahua", DeviceType.CAMERA, 0.95),
    "4C:11:BF": ("Dahua", DeviceType.CAMERA, 0.95),
    "54:92:09": ("Dahua", DeviceType.CAMERA, 0.95),
    "70:A4:F7": ("Dahua", DeviceType.CAMERA, 0.95),
    "9C:14:63": ("Dahua", DeviceType.CAMERA, 0.95),
    "A8:9A:93": ("Dahua", DeviceType.CAMERA, 0.95),
    "AC:F2:C5": ("Dahua", DeviceType.CAMERA, 0.95),
    "C0:39:5A": ("Dahua", DeviceType.CAMERA, 0.95),
    "E4:24:6C": ("Dahua", DeviceType.CAMERA, 0.95),
    "E8:1D:A8": ("Dahua", DeviceType.CAMERA, 0.95),
    # Axis Communications
    "00:40:8C": ("Axis", DeviceType.CAMERA, 0.95),
    "AC:CC:8E": ("Axis", DeviceType.CAMERA, 0.95),
    "B8:A4:4F": ("Axis", DeviceType.CAMERA, 0.95),
    # Vivotek
    "00:02:D1": ("Vivotek", DeviceType.CAMERA, 0.95),
    "00:13:9B": ("Vivotek", DeviceType.CAMERA, 0.95),
    # Hanwha (Samsung Techwin)
    "00:09:18": ("Hanwha", DeviceType.CAMERA, 0.95),
    "00:16:6C": ("Hanwha", DeviceType.CAMERA, 0.95),
    "00:1E:E2": ("Hanwha", DeviceType.CAMERA, 0.95),
    "00:24:90": ("Hanwha", DeviceType.CAMERA, 0.95),
    # Uniview
    "24:28:FD": ("Uniview", DeviceType.CAMERA, 0.95),
    "54:EE:87": ("Uniview", DeviceType.CAMERA, 0.95),
    "BC:AD:28": ("Uniview", DeviceType.CAMERA, 0.95),
    # =========================================================================
    # PRINTERS (Extended)
    # =========================================================================
    # Brother
    "00:17:C8": ("Brother", DeviceType.PRINTER, 0.95),
    "00:1B:A9": ("Brother", DeviceType.PRINTER, 0.95),
    "00:1E:69": ("Brother", DeviceType.PRINTER, 0.95),
    "00:80:77": ("Brother", DeviceType.PRINTER, 0.95),
    "30:05:5C": ("Brother", DeviceType.PRINTER, 0.95),
    "A4:5D:36": ("Brother", DeviceType.PRINTER, 0.95),
    "D4:62:EA": ("Brother", DeviceType.PRINTER, 0.95),
    # Xerox
    "00:00:AA": ("Xerox", DeviceType.PRINTER, 0.95),
    "00:08:02": ("Xerox", DeviceType.PRINTER, 0.95),
    "08:00:37": ("Xerox", DeviceType.PRINTER, 0.95),
    "B4:7A:F1": ("Xerox", DeviceType.PRINTER, 0.95),
    "9C:93:4E": ("Xerox", DeviceType.PRINTER, 0.95),
    # Ricoh
    "00:00:74": ("Ricoh", DeviceType.PRINTER, 0.95),
    "00:26:73": ("Ricoh", DeviceType.PRINTER, 0.95),
    "2C:BD:69": ("Ricoh", DeviceType.PRINTER, 0.95),
    # Kyocera
    "00:17:C9": ("Kyocera", DeviceType.PRINTER, 0.95),
    "00:C0:EE": ("Kyocera", DeviceType.PRINTER, 0.95),
    "38:59:F8": ("Kyocera", DeviceType.PRINTER, 0.95),
    "78:7B:8A": ("Kyocera", DeviceType.PRINTER, 0.95),
    # Konica Minolta
    "00:1C:A0": ("KonicaMinolta", DeviceType.PRINTER, 0.95),
    "00:25:58": ("KonicaMinolta", DeviceType.PRINTER, 0.95),
    "00:A0:BF": ("KonicaMinolta", DeviceType.PRINTER, 0.95),
    # =========================================================================
    # SMART HOME / IOT (Extended)
    # =========================================================================
    # Amazon (Echo, Ring, Fire)
    "00:FC:8B": ("Amazon", DeviceType.IOT, 0.9),
    "0C:47:C9": ("Amazon", DeviceType.IOT, 0.9),
    "10:2C:6B": ("Amazon", DeviceType.IOT, 0.9),
    "34:D2:70": ("Amazon", DeviceType.IOT, 0.9),
    "40:B4:CD": ("Amazon", DeviceType.IOT, 0.9),
    "44:65:0D": ("Amazon", DeviceType.IOT, 0.9),
    "50:DC:E7": ("Amazon", DeviceType.IOT, 0.9),
    "68:37:E9": ("Amazon", DeviceType.IOT, 0.9),
    "68:54:FD": ("Amazon", DeviceType.IOT, 0.9),
    "74:C2:46": ("Amazon", DeviceType.IOT, 0.9),
    "84:D6:D0": ("Amazon", DeviceType.IOT, 0.9),
    "A0:02:DC": ("Amazon", DeviceType.IOT, 0.9),
    "AC:63:BE": ("Amazon", DeviceType.IOT, 0.9),
    "B4:7C:9C": ("Amazon", DeviceType.IOT, 0.9),
    "CC:9E:A2": ("Amazon", DeviceType.IOT, 0.9),
    "FC:65:DE": ("Amazon", DeviceType.IOT, 0.9),
    "F0:F0:A4": ("Amazon", DeviceType.IOT, 0.9),
    # Google Nest/Home
    "18:D6:C7": ("GoogleNest", DeviceType.IOT, 0.9),
    "44:07:0B": ("GoogleNest", DeviceType.IOT, 0.9),
    "48:D6:D5": ("GoogleNest", DeviceType.IOT, 0.9),
    # Note: 54:60:09 and F4:F5:D8 are Chromecast (see APPLIANCE section)
    # Philips Hue
    "00:17:88": ("PhilipsHue", DeviceType.IOT, 0.95),
    "EC:B5:FA": ("PhilipsHue", DeviceType.IOT, 0.95),
    # Sonos
    "00:0E:58": ("Sonos", DeviceType.IOT, 0.95),
    "34:7E:5C": ("Sonos", DeviceType.IOT, 0.95),
    "48:A6:B8": ("Sonos", DeviceType.IOT, 0.95),
    "5C:AA:FD": ("Sonos", DeviceType.IOT, 0.95),
    "78:28:CA": ("Sonos", DeviceType.IOT, 0.95),
    "94:9F:3E": ("Sonos", DeviceType.IOT, 0.95),
    "B8:E9:37": ("Sonos", DeviceType.IOT, 0.95),
    # Ring (Amazon)
    "7C:64:56": ("Ring", DeviceType.IOT, 0.95),
    "28:C2:DD": ("Ring", DeviceType.IOT, 0.95),
    "A4:E4:E0": ("Ring", DeviceType.IOT, 0.95),
    # Shelly
    "8C:AA:B5": ("Shelly", DeviceType.IOT, 0.95),
    "BC:FF:4D": ("Shelly", DeviceType.IOT, 0.95),
    "C4:5B:BE": ("Shelly", DeviceType.IOT, 0.95),
    "34:94:54": ("Shelly", DeviceType.IOT, 0.95),
    # TP-Link/Kasa Smart Home
    "60:32:B1": ("TPLinkSmart", DeviceType.IOT, 0.9),
    "1C:61:B4": ("TPLinkSmart", DeviceType.IOT, 0.9),
    "98:DA:C4": ("TPLinkSmart", DeviceType.IOT, 0.9),
    "B0:A7:32": ("TPLinkSmart", DeviceType.IOT, 0.9),
    # =========================================================================
    # SMART APPLIANCES (TVs, ACs, etc.)
    # =========================================================================
    # Samsung Smart TV/Appliances
    "00:E0:64": ("SamsungTV", DeviceType.APPLIANCE, 0.85),
    "64:1C:AE": ("SamsungTV", DeviceType.APPLIANCE, 0.85),
    "8C:79:F5": ("SamsungTV", DeviceType.APPLIANCE, 0.85),
    "BC:8C:CD": ("SamsungTV", DeviceType.APPLIANCE, 0.85),
    # LG Smart TV
    "64:BC:0C": ("LGTV", DeviceType.APPLIANCE, 0.85),
    "C4:36:C0": ("LGTV", DeviceType.APPLIANCE, 0.85),
    "D8:E0:E1": ("LGTV", DeviceType.APPLIANCE, 0.85),
    # Sony Bravia
    "00:EB:2D": ("SonyTV", DeviceType.APPLIANCE, 0.85),
    "04:5D:4B": ("SonyTV", DeviceType.APPLIANCE, 0.85),
    "70:26:05": ("SonyTV", DeviceType.APPLIANCE, 0.85),
    "FC:F1:52": ("SonyTV", DeviceType.APPLIANCE, 0.85),
    # TCL / Hisense (Popular in Indonesia)
    "14:3F:D3": ("TCL", DeviceType.APPLIANCE, 0.85),
    "90:D7:EB": ("TCL", DeviceType.APPLIANCE, 0.85),
    "68:9E:19": ("Hisense", DeviceType.APPLIANCE, 0.85),
    "C8:02:A6": ("Hisense", DeviceType.APPLIANCE, 0.85),
    # Roku
    "B0:A7:37": ("Roku", DeviceType.APPLIANCE, 0.9),
    "B8:3E:59": ("Roku", DeviceType.APPLIANCE, 0.9),
    "C8:3A:6B": ("Roku", DeviceType.APPLIANCE, 0.9),
    "D8:31:34": ("Roku", DeviceType.APPLIANCE, 0.9),
    # Apple TV
    "40:33:1A": ("AppleTV", DeviceType.APPLIANCE, 0.9),
    "68:64:4B": ("AppleTV", DeviceType.APPLIANCE, 0.9),
    "B0:34:95": ("AppleTV", DeviceType.APPLIANCE, 0.9),
    # Chromecast
    "54:60:09": ("Chromecast", DeviceType.APPLIANCE, 0.9),
    "6C:AD:F8": ("Chromecast", DeviceType.APPLIANCE, 0.9),
    "F4:F5:D8": ("Chromecast", DeviceType.APPLIANCE, 0.9),
    # =========================================================================
    # DESKTOP (Extended)
    # =========================================================================
    # Acer
    "00:01:45": ("Acer", DeviceType.DESKTOP, 0.85),
    "60:6D:C7": ("Acer", DeviceType.DESKTOP, 0.85),
    "7C:D3:0A": ("Acer", DeviceType.DESKTOP, 0.85),
    "B8:AE:ED": ("Acer", DeviceType.DESKTOP, 0.85),
    # MSI
    "00:D8:61": ("MSI", DeviceType.DESKTOP, 0.85),
    "4C:CC:6A": ("MSI", DeviceType.DESKTOP, 0.85),
    "80:B6:55": ("MSI", DeviceType.DESKTOP, 0.85),
    # Gigabyte
    "00:24:1D": ("Gigabyte", DeviceType.DESKTOP, 0.85),
    "1C:1B:0D": ("Gigabyte", DeviceType.DESKTOP, 0.85),
    "94:DE:80": ("Gigabyte", DeviceType.DESKTOP, 0.85),
    "E0:D5:5E": ("Gigabyte", DeviceType.DESKTOP, 0.85),
    # MediaTek (WiFi chipsets - often laptops)
    "00:0C:43": ("MediaTek", DeviceType.DESKTOP, 0.7),
    "00:13:E0": ("MediaTek", DeviceType.DESKTOP, 0.7),
    "74:E5:43": ("MediaTek", DeviceType.DESKTOP, 0.7),
}


# ==============================================================================
# DEVICE CLASSIFIER SERVICE
# ==============================================================================


class DeviceClassifier:
    """Service for classifying devices based on MAC address."""

    def __init__(self) -> None:
        self._db = MAC_VENDOR_DB

    @staticmethod
    def normalize_mac(mac: str) -> str:
        """
        Normalize MAC address to XX:XX:XX format (uppercase).

        Handles formats: AA:BB:CC:DD:EE:FF, AA-BB-CC-DD-EE-FF, AABBCCDDEEFF
        """
        # Remove common separators and convert to uppercase
        clean = mac.upper().replace("-", "").replace(":", "").replace(".", "")

        if len(clean) < 6:
            return ""

        # Take first 6 characters (OUI) and format as XX:XX:XX
        return f"{clean[0:2]}:{clean[2:4]}:{clean[4:6]}"

    def classify(self, mac_address: str) -> DeviceInfo:
        """
        Classify a device based on its MAC address.

        Args:
            mac_address: MAC address in any common format

        Returns:
            DeviceInfo with type, vendor, and confidence
        """
        oui = self.normalize_mac(mac_address)

        if not oui:
            return DeviceInfo(
                device_type=DeviceType.UNKNOWN,
                vendor="Unknown",
                confidence=0.0,
            )

        # Lookup in database
        if oui in self._db:
            vendor, device_type, confidence = self._db[oui]
            logger.debug(
                "device.classified",
                mac=mac_address,
                oui=oui,
                vendor=vendor,
                device_type=device_type.value,
            )
            return DeviceInfo(
                device_type=device_type,
                vendor=vendor,
                confidence=confidence,
            )

        # Unknown OUI
        logger.debug("device.unknown_oui", mac=mac_address, oui=oui)
        return DeviceInfo(
            device_type=DeviceType.UNKNOWN,
            vendor="Unknown",
            confidence=0.0,
            details={"oui": oui},
        )

    def is_mobile(self, mac_address: str) -> bool:
        """Check if device is classified as mobile."""
        info = self.classify(mac_address)
        return info.device_type == DeviceType.MOBILE

    def is_desktop(self, mac_address: str) -> bool:
        """Check if device is classified as desktop."""
        info = self.classify(mac_address)
        return info.device_type == DeviceType.DESKTOP

    def is_network_device(self, mac_address: str) -> bool:
        """Check if device is network infrastructure."""
        info = self.classify(mac_address)
        return info.device_type == DeviceType.NETWORK

    def is_iot(self, mac_address: str) -> bool:
        """Check if device is IoT."""
        info = self.classify(mac_address)
        return info.device_type == DeviceType.IOT


# Singleton instance
device_classifier = DeviceClassifier()


# ==============================================================================
# HELPER FUNCTIONS (for policy integration)
# ==============================================================================


@lru_cache(maxsize=10000)
def get_device_type(mac: str) -> str:
    """Get device type string for policy matching (cached)."""
    return device_classifier.classify(mac).device_type.value


@lru_cache(maxsize=10000)
def get_device_vendor(mac: str) -> str:
    """Get device vendor for policy matching (cached)."""
    return device_classifier.classify(mac).vendor


def inject_device_context(context: dict[str, Any]) -> dict[str, Any]:
    """
    Inject Device-Type and Device-Vendor into policy context.

    Looks for MAC in common RADIUS attributes:
    - Calling-Station-Id (client MAC)
    - Called-Station-Id (AP BSSID)
    """
    # Try Calling-Station-Id first (client MAC)
    calling_station = context.get("Calling-Station-Id", "")

    if calling_station and len(calling_station) >= 12:
        # Could be MAC or phone number, check for : or -
        if any(c in calling_station for c in [":", "-"]) or len(calling_station) == 12:
            device_info = device_classifier.classify(calling_station)
            context["Device-Type"] = device_info.device_type.value
            context["Device-Vendor"] = device_info.vendor
            context["Device-Confidence"] = device_info.confidence

    return context
