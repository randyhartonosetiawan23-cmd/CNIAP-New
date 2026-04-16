# CoA (Change of Authorization) Troubleshooting manual

**Symptom**: You click "Disconnect User" in the Admin Panel, it says "Success", but the user is still connected.

## 1. Theory of Operation
CoA is a **Push** packet.
1.  **Standard RADIUS**: NAS (Client) -> Server. (Pull)
2.  **CoA**: Server -> NAS (Port 3799). (Push)

### Troubleshooting Flowchart
```mermaid
flowchart TD
    Start[Disconnect Clicked] --> CheckIP{Is NAS IP Reachable?}
    CheckIP -- No --> VPN[Fix VPN / Routing]
    CheckIP -- Yes --> CheckPort{Is UDP 3799 Open?}
    CheckPort -- No --> Firewall[Add Input Rule on NAS]
    CheckPort -- Yes --> CheckSecret{Do Secrets Match?}
    CheckSecret -- No --> Config[Fix radius client config]
    CheckSecret -- Yes --> Success[CoA ACK]
```

## 2. Common Points of Failure

### A. Firewalls (The #1 Cause)
The NAS (Mikrotik) usually blocks incoming connections on WAN interface.
- **Fix**: Allow UDP 3799 on Input Chain.
- **Test**: `nmap -sU -p 3799 <NAS_IP>`

### B. NAT Traversal
If the NMS is in the Cloud (AWS) and Mikrotik is behind a home NAT, **CoA will fail**. The Cloud cannot initiate a connection to a private IP.
- **Solution**: Use **VPN** (Wireguard/OpenVPN) so NMS and NAS are on the same virtual network.

### C. Wrong Secret
CoA sometimes uses a different secret than Auth.
- In `sites-enabled/default` (FreeRADIUS), check `home_server`.

### D. Debug Command
Run this on the NMS server to see exactly what's failing:
```bash
echo "User-Name=testuser" | radclient -x <NAS_IP>:3799 disconnect <SECRET>
```
- **Response**: `CoA-ACK` (Good), `CoA-NAK` (Bad), or Timeout (Network Issue).
