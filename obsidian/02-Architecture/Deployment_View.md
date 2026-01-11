# Deployment & Infrastructure (Context Level 2)

This diagram serves as a **Deployment Diagram**, showing how software containers map to the underlying infrastructure and where the security boundaries lie.

```mermaid
c4container
    title Deployment Diagram: Container Trust Boundaries

    Boundary(trust_internet, "Untrusted Zone (Internet)") {
        Person_Ext(student, "Student", "Mobile/Laptop")
    }

    Boundary(trust_lan, "Trusted LAN (Campus)") {
        Person(admin, "Network Admin", "Management PC")
        System_Ext(nas, "NAS / Access Point", "Mikrotik/Ruijie")
    }

    deploymentNode(server, "NMS Server (Ubuntu Linux)") {
        
        deploymentNode(docker, "Docker Environment") {
            
            Boundary(net_backend, "Backend Network (Internal)") {
                Container(backend, "Backend API", "FastAPI", "Port 8000")
                Container(worker, "Async Worker", "TaskIQ", "Internal Only")
                Container(scheduler, "Scheduler", "TaskIQ", "Internal Only")
                Container(rust, "Rust Engine", "Rust", "Port 8090 (Internal)")
            }

            Boundary(net_data, "Data Persistence Layer (Secured)") {
                ContainerDb(db, "PostgreSQL", "TimescaleDB", "Port 5432")
                ContainerDb(redis, "Redis", "Cache", "Port 6379")
                ContainerDb(mq, "RabbitMQ", "Broker", "Port 5672")
            }

            Boundary(net_public, "Public Facing / Edge") {
                Container(frontend, "Admin Dashboard", "Next.js", "Port 3000")
                Container(radius, "FreeRADIUS", "Daemon", "UDP 1812/1813")
            }
        }
    }

    %% Relationships
    admin --> frontend : "HTTPS (Port 3000)"
    student -.-> nas : "WiFi Connection"
    nas --> radius : "RADIUS Auth (UDP)"

    frontend --> backend : "Internal API Call"
    radius --> rust : "FFI / HTTP"
    
    backend --> db
    backend --> redis
    backend --> mq
    
    rust --> db
    rust --> mq

    %% Trust Boundary Notes
    UpdateElementStyle(trust_internet, $fontColor="red", $borderColor="red")
    UpdateElementStyle(trust_lan, $fontColor="green", $borderColor="green")
```

## 2. Data Persistence (Volumes)
We map host directories to containers to ensure data survives container restarts.

| Service | Container Path | Host Path | Purpose |
|---------|----------------|-----------|---------|
| **PostgreSQL** | `/var/lib/postgresql/data` | `./data/postgres` | Primary Database storage |
| **Grafana** | `/var/lib/grafana` | `./data/grafana` | Dashboard configurations |
| **FreeRADIUS** | `/etc/raddb/clients.conf` | `./config/raddb/clients.conf` | Loading NAS secrets |
| **Backend** | `/app/static` | `./public/static` | Serving Voucher PDFs |

## 3. Network Security Zones
1.  **Untrusted Zone**: The Internet and Student devices. Zero trust applied here.
2.  **Trusted LAN**: Admin workstations and Infrastructure devices (NAS). Controlled access via Management VLAN.
3.  **Docker Internal**: Isolated bridge network. No direct access from outside except via exposed ports (3000, 1812).
4.  **Data Layer**: Strictly internal. Only accessible by Backend and Rust containers.
