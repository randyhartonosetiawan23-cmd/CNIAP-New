# Ruijie AP Configuration (Enterprise 802.1x)

## 1. Concept
Unlike Mikrotik Hotspot (Captive Portal), Ruijie APs often use **WPA2-Enterprise**. The user enters their Username/Password directly into their phone/laptop WiFi settings.

## 2. Ruijie Cloud Setup

1.  **Project** > **Config** > **SSID**.
2.  **Auth Mode**: WPA2-Enterprise.
3.  **RADIUS Server**:
    - IP: `192.168.1.10` (Your NMS)
    - Port: 1812 (Auth), 1813 (Acct)
    - Secret: `mysecuresecret`
4.  **Advanced**:
    - **Accounting**: Enable (Required for bandwidth tracking).
    - **Interim Interval**: 300 seconds (5 minutes).

## 3. VLAN Mapping
You can map specific users to specific VLANs based on the RADIUS reply.
- **Attribute**: `Tunnel-Private-Group-Id`
- **Logic**: If RADIUS sends generic `VLAN-ID=10`, the AP puts that user on VLAN 10.

## 4. Troubleshooting
If users can't connect:
- Check **Reachability**: Can the AP ping the NMS?
- Check **Secret**: Does the Ruijie secret match `clients.conf` in FreeRADIUS?
