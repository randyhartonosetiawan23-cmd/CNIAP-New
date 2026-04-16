# Network Topology Diagram

This diagram visualizes the physical and logical network layout of the CNIAP Enterprise deployment, highlighting VLAN segmentation and hardware hierarchy.

```mermaid
graph TD
    subgraph Internet
        ISP[ISP Connection]
    end

    subgraph Firewall_Router [Core Router (Gateway)]
        Mikrotik[Mikrotik CCR / Gateway]
    end

    subgraph Core_Switching [Core Layer]
        CoreSwitch[Core Switch (L3)]
    end

    subgraph Distribution_Layer [Distribution Layer]
        DistSwitch[Distribution Switch]
    end

    subgraph Access_Layer [Access Layer & VLANs]
        
        subgraph VLAN_10_MGM [VLAN 10: Management]
            style VLAN_10_MGM fill:#f9f,stroke:#333
            NMS_Server[NMS Server (App + DB)]
            Radius_Server[FreeRADIUS + Rust Engine]
            Zabbix[Zabbix Monitor]
            AdminPC[Admin Workstation]
        end

        subgraph VLAN_20_STAFF [VLAN 20: Staff/Lecturers]
            style VLAN_20_STAFF fill:#bbf,stroke:#333
            StaffAP[Ruijie AP (Staff SSID)]
            StaffPC[Staff Laptops]
        end

        subgraph VLAN_30_STUDENT [VLAN 30: Students]
            style VLAN_30_STUDENT fill:#bfb,stroke:#333
            StudentAP[Ruijie AP (Student SSID - 802.1X)]
            StudentDevice[Student Phones/Laptops]
        end
    end

    %% Connections
    ISP === Mikrotik
    Mikrotik === CoreSwitch
    CoreSwitch === DistSwitch
    
    DistSwitch --- NMS_Server
    DistSwitch --- Radius_Server
    DistSwitch --- StaffAP
    DistSwitch --- StudentAP

    %% Logical Flows (RADIUS)
    StaffAP -.->|Radius Auth 1812| Radius_Server
    StudentAP -.->|Radius Auth 1812| Radius_Server
    Mikrotik -.->|Flow/SNMP| NMS_Server

    %% NMS Control
    NMS_Server -.->|CoA Disconnect 3799| StaffAP
    NMS_Server -.->|CoA Disconnect 3799| StudentAP
    NMS_Server -.->|API/SSH| Mikrotik
```

## Key Components
- **Core Router**: Handles internet breakout, NAT, and Inter-VLAN routing (if not on Core Switch).
- **Core Switch**: High-speed backbone aggregation.
- **NMS Server**: Placed in the secure Management VLAN (10). accessible only by Admins.
- **Access Points**: Multi-SSID support mapping to different VLANs (Staff -> VLAN 20, Student -> VLAN 30).
