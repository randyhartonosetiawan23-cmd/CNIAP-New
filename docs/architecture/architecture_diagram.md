```mermaid
graph TD
    %% Nodes
    User[🌍 Public User / Internet]
    
    subgraph "Ubuntu Host (Bare Metal)"
        Nginx[🚦 Nginx Reverse Proxy]
        note[("Runs natively on OS (Port 80/443)<br/>Manages SSL & Public DNS")]
        
        subgraph "Docker Environment"
            Front[🎨 Remote Frontend Container<br/>(Port 3000)]
            Back[⚙️ Backend-API Container<br/>(Port 8000)]
        end
    end

    %% Edges
    User -- "https://nms.kampus.id" --> Nginx
    Nginx -- "proxy_pass http://127.0.0.1:8000" --> Back
    Nginx -- "proxy_pass http://127.0.0.1:3000" --> Front
    
    %% Styles
    style Nginx fill:#009900,color:white,stroke:#333
    style Front fill:#2496ED,color:white,stroke:#333
    style Back fill:#3776AB,color:white,stroke:#333
```
