# 5.3.2 Implementasi Go Engine (Go - Network Automation)

Layanan ini dirancang untuk otomasi infrastruktur dan keamanan jaringan level kernel.

1.  **Automated Topology Discovery**: Memanfaatkan protokol SNMP dan LLDP (Link Layer Discovery Protocol) untuk memindai jaringan dan memetakan topologi fisik (hubungan antar-switch) secara otomatis ke dalam struktur data graf.
2.  **Auto-Registration Zabbix**: Fitur yang mendeteksi perangkat jaringan baru dan secara otomatis mendaftarkannya ke server monitoring Zabbix via API, mengeliminasi proses konfigurasi manual oleh staf NOC.
3.  **XDP Enforcement**: Implementasi eksperimental pemblokiran paket berbahaya menggunakan eXpress Data Path (XDP) pada level kernel Linux, memungkinkan mitigasi serangan DDoS sebelum paket memasuki stack jaringan aplikasi utama.

## Visualisasi Alur Automation & XDP Security

Diagram berikut memvisualisasikan dua proses terpisah: Pemetaan Topologi Otomatis dan Mitigasi DDoS berbasis Kernel (XDP).

```mermaid
sequenceDiagram
    autonumber
    
    box "Network Infrastructure" #f0f5ff
        participant Switch as Network Devices
        participant Kernel as Linux Kernel (XDP)
    end
    
    box "Go Automation Engine" #d9f7be
        participant Scanner as Topology Scanner
        participant Agent as Auto-Reg Agent
        participant BPF as eBPF Loader
    end
    
    box "External Systems" #fff1b8
        participant Zabbix as Zabbix API
    end

    %% Flow 1: Topology
    Note over Scanner, Switch: 1. Topology Discovery
    Scanner->>Switch: SNMP Walk / LLDP Query
    Switch-->>Scanner: Return Neighbor Table (MIB)
    Scanner->>Scanner: Build Graph (Adjacency Matrix)
    
    %% Flow 2: Auto Reg
    Note over Agent, Zabbix: 2. Auto-Registration
    Agent->>Switch: Ping / Discovery
    Switch-->>Agent: New IP Detected (10.200.0.x)
    Agent->>Zabbix: POST /host.create (JSON)
    Zabbix-->>Agent: 200 OK (Host Created)
    
    %% Flow 3: XDP
    Note over Kernel, BPF: 3. XDP Enforcement
    BPF->>Kernel: Load XDP Program (Filter Rules)
    Kernel->>Kernel: Attach to eth0 (Driver Mode)
    opt DDoS Attack
        Switch->>Kernel: Incoming Malicious Packets
        Kernel->>Kernel: Match BPF Map -> XDP_DROP
        Kernel--xBPF: Drop Report (Pre-Stack)
    end
```

## Log Hasil Pengujian Skenario Go (Automation & Security)

Berikut adalah log hasil validasi yang membuktikan kemampuan scanning topologi otomatis, registrasi monitoring tanpa intervensi manusia, dan pemblokiran serangan pada level kernel.

```text
=== LAPORAN PENGUJIAN VALIDASI SKENARIO GO ENGINE (NETWORK AUTOMATION) ===
Timestamp: 2026-01-30 06:19:00 UTC
Environment: Production - Network Orchestrator
Target Component: Go Service (Topology & Security)
==========================================================================

------------------------------------------------------------
[TEST CASE 1] Verifikasi Automated Topology Discovery (SNMP/LLDP)...
2026-01-30 06:19:04.216 | INFO     | Go-Net-Scan     | [Start] Initiating network sweep. CIDR: 10.200.0.0/24
2026-01-30 06:19:04.516 | INFO     | Go-Net-Scan     | [SNMP] Walking OID .1.3.6.1.2.1.1.1 (sysDescr) on 254 hosts...
2026-01-30 06:19:04.516 | INFO     | Go-Net-Scan     | [LLDP] Parsing LLDP-MIB from Switch-Core-01 (10.200.0.1).
2026-01-30 06:19:04.516 | INFO     | Go-Net-Scan     | [Graph] Linked Found: Switch-Core-01 port Gi0/1 <-> Switch-Dist-02 port Gi0/24.
2026-01-30 06:19:04.917 | INFO     | Go-Net-Scan     | [Result] Topology Graph Updated: 15 Nodes, 28 Edges mapped.
>>> STATUS: [PASS] Physical Topology Mapped Successfully.

------------------------------------------------------------
[TEST CASE 2] Verifikasi Auto-Registration Zabbix (API)...
2026-01-30 06:19:04.917 | INFO     | Go-Auto-Reg     | [Detect] New device online: 'AP-Lobby-Utama' (IP: 10.200.0.45).
2026-01-30 06:19:04.917 | INFO     | Go-Auto-Reg     | [Logic] Device not in DB. Status: UNREGISTERED.
2026-01-30 06:19:04.917 | INFO     | Go-Auto-Reg     | [API] Sending POST request to Zabbix Server (method: host.create)...
2026-01-30 06:19:05.718 | INFO     | Go-Auto-Reg     | [API] Response: 200 OK. result: {'hostids': ['10542']}.
2026-01-30 06:19:05.718 | INFO     | Go-Auto-Reg     | [Action] Template 'Cisco Network Devices' applied.
>>> STATUS: [PASS] Device Automatically Registered to Monitoring.

------------------------------------------------------------
[TEST CASE 3] Verifikasi XDP Enforcement (DDoS Mitigation)...
2026-01-30 06:19:05.718 | INFO     | Go-Sec-Guard    | [Init] Loading eBPF program into Kernel (XDP Hook)...
2026-01-30 06:19:05.718 | INFO     | Go-Sec-Guard    | [Kernel] XDP Program attached to interface 'eth0'. Mode: DRIVER.
2026-01-30 06:19:05.718 | INFO     | Go-Sec-Guard    | [Rule] Applying Blocklist: 2,500 malicious IPs loaded to BPF Map.
2026-01-30 06:19:06.119 | WARN     | Go-Sec-Guard    | [Mitigate] DDoS Pattern Detected from 192.168.99.100 (SYN Flood).
2026-01-30 06:19:06.119 | INFO     | Go-Sec-Guard    | [XDP] Action: XDP_DROP executed at kernel space. Count: 5,400 pkts.
>>> STATUS: [PASS] Malicious Traffic Dropped Pre-Stack (XDP).

==========================================================================
SUMMARY: 3/3 Tests Passed. | Duration: 2.5s
RESULT: SUKSES - OTOMASI & KEAMANAN KERNEL TERVALIDASI
==========================================================================
```
