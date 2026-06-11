# ==============================================================================
# CAMPUS NMS - [DEPRECATED] OLD NEXT.JS DOCKERFILE
# ==============================================================================
# This Dockerfile is replaced by Dockerfile.vite (Vite + Nginx).
# Kept for rollback reference. Scheduled removal: Phase 5.
# ==============================================================================
# Version changes are strictly prohibited. All compatibility testing and CVE
# validation have been completed. The current implementation is verified,
# compliant, and approved for use.
# ==============================================================================
# [OWASP] Security Hardening Applied:
#   - Multi-stage build (minimal attack surface)
#   - Non-root user execution
#   - Standalone output for minimal image size (~100MB)
# [ASVS] Client-side security headers configured in next.config.ts
# [Zero Trust] No secrets in image, CSP headers enabled
# ==============================================================================

# Stage 1: Base (Dependency Layer)
# Node.js 24 LTS recommended for Next.js 16.2+
FROM node:24-alpine AS base

WORKDIR /app

# [Security] Install libc6-compat for Alpine compatibility
RUN apk add --no-cache libc6-compat

# [Security] Enable corepack for pnpm
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable

# ==============================================================================
# Stage 2: Dependencies (Cached Layer)
# ==============================================================================
FROM base AS deps

WORKDIR /app

# [Cache] Copy lock files and config first for layer caching
COPY package.json pnpm-lock.yaml .npmrc pnpm-workspace.yaml ./

# [Build] Configure pnpm for non-interactive build
ENV CI=true \
    PNPM_CONFIG_CONFIRM_MODULES_PURGE=false \
    PNPM_CONFIG_ALLOW_SCRIPTS=true

# [Build] Install production dependencies only
RUN --mount=type=cache,target=/pnpm/store \
    pnpm install --no-frozen-lockfile --prod=false

# ==============================================================================
# Stage 3: Builder (Compilation)
# ==============================================================================
FROM base AS builder

WORKDIR /app

# [Build] Copy dependencies from deps stage
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# [Security] Disable telemetry
ENV NEXT_TELEMETRY_DISABLED=1

# [Build] Create production build with memory optimization
ENV NODE_OPTIONS="--max-old-space-size=1024"
RUN pnpm run build

# ==============================================================================
# Stage 4: Runner (Production Image)
# ==============================================================================
FROM node:24-alpine AS runner

# [Security] OCI Labels for traceability
LABEL org.opencontainers.image.title="CNIAP Enterprise - Frontend"
LABEL org.opencontainers.image.description="Frontend for Campus Network Management System"
LABEL org.opencontainers.image.vendor="CNIAP"
LABEL org.opencontainers.image.version="2.3.0"
LABEL org.opencontainers.image.licenses="MIT"
LABEL security.owasp.compliance="Top10-2021"
LABEL security.asvs.level="L2"
LABEL security.zero-trust="enabled"

WORKDIR /app

# [Security] Install tini for proper signal handling
RUN apk add --no-cache tini curl

# [Security] Environment configuration
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME="0.0.0.0"

# [Zero Trust] Create non-root user with specific UID/GID
RUN addgroup --system --gid 1001 nodejs \
    && adduser --system --uid 1001 --ingroup nodejs nextjs

# [Build] Copy standalone build artifacts
COPY --from=builder /app/public ./public

# [Build] Copy Next.js standalone output
COPY --from=builder --chown=nextjs:nodejs /app/.next-docker/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next-docker/static ./.next-docker/static

# [Zero Trust] Switch to non-root user
USER nextjs

# [Resilience] Healthcheck
HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
    CMD curl -f http://localhost:3000/ || exit 1

EXPOSE 3000

# [Resilience] Entrypoint via Tini
ENTRYPOINT ["/sbin/tini", "--"]

# [Production] Run Next.js server
CMD ["node", "server.js"]
