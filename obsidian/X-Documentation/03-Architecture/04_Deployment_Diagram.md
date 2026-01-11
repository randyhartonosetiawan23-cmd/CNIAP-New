# Diagram Deployment Infrastruktur

Menggambarkan bagaimana kontainer perangkat lunak CNIAP dipetakan ke infrastruktur fisik/virtual dalam lingkungan Produksi.

```mermaid
C4Deployment
    title Deployment Diagram - On-Premise / Private Cloud Cluster
    
    Deployment_Node(server, "Application Server (Linux)", "Ubuntu 24.04 LTS | Bond0 | Kernel 6.8+") {
        
        Deployment_Node(docker, "Docker Engine (Enterprise)", "Runtime Containerization") {
            
            Deployment_Node(net_public, "Public Access Bridge", "DMZ | Ports 80/443") {
                Container(nginx, "Nginx Edge Proxy", "TLS 1.3 Termination | WAF")
            }
            
            Deployment_Node(net_app, "Secure App Network", "Isolated Bridge") {
                Container(fe, "Frontend Cluster", "Next.js 16")
                Container(be, "Backend Core", "FastAPI + Pydantic v2")
                Container(go_svc, "Go Engine (The Shield)", "eBPF/XDP Accelerated")
                Container(rust_svc, "Rust Engine (Analytics)", "High-Throughput Collector")
                Container(rad, "FreeRADIUS", "AAA Service")
            }
            
            Deployment_Node(net_data, "Restricted Data Network", "No External Route") {
                ContainerDb(pg, "PostgreSQL 16", "Metadata & Config")
                ContainerDb(timescale, "TimescaleDB", "Telemetry Hypertable")
                ContainerDb(redis, "Redis 7.4", "Active Sessions & Cache")
                ContainerQueue(rmq, "RabbitMQ 4.0", "Internal Event Bus")
            }
        }
    }
    
    Deployment_Node(backup_srv, "Backup Server", "NAS / S3 Compatible") {
        Container(backup, "Daily Snapshots", "Encrypted Archives")
    }

    Rel(nginx, fe, "Load Balance")
    Rel(nginx, fe2, "Load Balance")
    Rel(be, pg, "Persist")
    Rel(server, backup_srv, "Restic Backup", "SFTP/S3")
```

## Spesifikasi Perangkat Keras Minimum (Rekomendasi 2026)
*   **CPU**: 4 vCPU (x86_64 atau ARM64)
*   **RAM**: 8 GB (Minimum) / 16 GB (Disarankan untuk AI features)
*   **Storage**: 100 GB SSD (NVMe disarankan untuk Database)
*   **Network**: 1 Gbps NIC
