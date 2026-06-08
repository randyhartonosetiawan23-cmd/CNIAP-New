# Fase 0 — Current Architecture Baseline

## Status: Pre-Migration

### Route Inventory
- page.tsx: 69
- layout.tsx: 3 (root, portal, radius/sessions)
- loading.tsx: 1
- not-found.tsx: 1

### Import Audit
- next/* imports: 53 files
- next/navigation: 27 files
- next/link: 13 files
- next/image: 4 files
- next/font/google: 3 files / 4 imports

### Current Architecture
```
Browser
  -> https://acc.politala.ac.id/cniap/*
    -> Traefik (PathPrefix /cniap)
      -> Next.js standalone server :3000
        |- App Router frontend
        |- rewrites /api/v1/* -> backend:8000
```

### WebSocket
```
Browser
  -> wss://acc.politala.ac.id/api/v1/ws?token=...
    -> Traefik (Host acc, no PathPrefix)
      -> backend:8000 (direct, NOT via Next.js)
```

### API Communication
- NEXT_PUBLIC_API_URL="" (empty)
- api-client.ts resolves to: /cniap/api/v1 (same-origin, via Next.js proxy)
- WebSocket connects to: /api/v1/ws (direct to backend)

### Env Vars (frontend.env)
- NEXT_PUBLIC_API_URL=""
- NEXT_PUBLIC_APP_NAME="CNIAP Enterprise (Dev)"
- NEXT_PUBLIC_APP_VERSION="2.2.0-dev"
- NEXT_PUBLIC_ENABLE_ANALYTICS=false
- NEXT_PUBLIC_ENABLE_PWA=false

### Theme
- GlobalProviders uses CUSTOM ThemeContext (@/context/ThemeContext)
- next-themes is NOT used by GlobalProviders (dead code)
- ThemeProvider.tsx wraps next-themes but is NOT imported by GlobalProviders

### Package Manager
- pnpm (already in use)
- pnpm-lock.yaml stable
- pnpm-workspace.yaml exists

### Deployment
- Traefik v3.2 as reverse proxy
- Frontend container: cniap-v2-ui-frontend (image: cniap-v2-frontend)
- Frontend runs: node server.js (Next.js standalone)
- Port: 3000
- Memory: no explicit limit (12GB available)
- Docker compose target: deps (dev mode with bind mount)
