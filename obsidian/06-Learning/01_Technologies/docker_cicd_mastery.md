# DevOps Mastery: Docker & CI/CD

## 1. Docker Best Practices

### Multi-Stage Builds (The "Small Image" Secret)
We don't ship compiliers to production.
**Dockerfile Concept**:
1.  **Stage 1 (Builder)**: Install `gcc`, `cargo`, `poetry`. Build the app. Size: 1.5GB.
2.  **Stage 2 (Runtime)**: `python:slim`. Copy *only* the virtualenv from Stage 1. Output Size: 150MB.

### Visual Pipeline
```mermaid
flowchart LR
    subgraph Build_Stage
    SRC[Source Code] -->|Poetry Install| VENV[VirtualEnv (1GB)]
    end
    
    subgraph Runtime_Stage
    VENV -->|Copy Only VENV| FINAL[Final Image (150MB)]
    end
    
    Build_Stage -- Discarded --> TRASH[Compilers / Cache]
```

### Layer Caching
Order matters.
```dockerfile
# GOOD
COPY pyproject.toml .       # 1. Copy Deps definition
RUN poetry install          # 2. Install Deps (Cached unless deps change)
COPY . .                    # 3. Copy Code (Changes frequently)
```
If you swap 2 and 3, Docker re-installs dependencies every time you change a comment in your code. Slow!

### `.dockerignore`
Crucial file. Prevents `node_modules`, `__pycache__`, and `.env` files from being copied into the image.

## 2. CI/CD Pipeline (GitHub Actions)

### Continuous Integration (CI)
Runs on every Pull Request.
1.  **Safety Check**: `ruff check .` (Linting), `bandit` (Security).
2.  **Testing**: `pytest`.
3.  **Build Check**: `docker build .` (Ensures Dockerfile isn't broken).

### Continuous Deployment (CD)
Runs on merge to `main`.
1.  **Push Registry**: Tags image `latest` and pushes to Ghcr.io aka GitHub Container Registry.
2.  **Deploy**: SSH into the VPS, `docker compose pull && docker compose up -d`.

### Secrets
Secrets (API Keys, SSH Keys) are injected via GitHub Secrets. They are never hardcoded in the YAML pipeline.
