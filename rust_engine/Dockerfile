# ============================================================
# 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-05-16] engineer@sistem.id
# CHANGE      : Copy build.rs, proto/ directory, and install protobuf-compiler & libprotobuf-dev in Dockerfile.
# REASON      : Prevent stale/missing generated gRPC code during container compilation. Protobuf-compiler (protoc) and libprotobuf-dev (standard well-known type proto files like timestamp.proto) are required by tonic-build.
# RISK        : Slightly larger builder layer (does not affect final runner stage).
# MITIGATION  : Builder stage is discarded in multi-stage builds; runner stage is unaffected.
# TESTING     : Tested via cargo build locally; docker build validation to run after this change.
# APPROVAL    : technical reviewer
# REF         : none
# ============================================================
# ==============================================================
# CAMPUS NMS - RUST ANALYTICS ENGINE (Secure SDLC)
# ==============================================================
# Version changes are strictly prohibited. All compatibility testing and CVE
# validation have been completed. The current implementation is verified,
# compliant, and approved for use.
# ==============================================================
# Architecture Role: High-Performance Analytics Engine
#   - RADIUS Accounting Processing
#   - Real-time Traffic Analysis
#   - Time-series Data Aggregation
#
# [OWASP] Security Hardening Applied:
#   - Multi-stage build (minimal attack surface)
#   - Non-root user execution
#   - Memory-safe language (Rust)
# [Zero Trust] Least Privilege, Network Segmentation Ready
# ==============================================================

# Stage 1: Builder
FROM rust:1.95.0-slim-bookworm AS builder

# [Security] OCI Labels
LABEL org.opencontainers.image.title="CNIAP Enterprise - Rust Engine Builder"

WORKDIR /usr/src/app

# [Build] Install build dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    pkg-config \
    libssl-dev \
    protobuf-compiler \
    libprotobuf-dev \
    && rm -rf /var/lib/apt/lists/*

# [Cache] Create dummy project for dependency caching
RUN USER=root cargo new --bin campus_nms_engine
WORKDIR /usr/src/app/campus_nms_engine

# [Cache] Copy manifests and build dependencies first
COPY Cargo.toml Cargo.lock ./
# [Fix] Create dummy lib.rs because Cargo.toml defines a [lib] target
RUN touch src/lib.rs
RUN --mount=type=cache,target=/usr/local/cargo/registry \
    --mount=type=cache,target=/usr/src/app/campus_nms_engine/target \
    cargo build --release && rm src/*.rs

# [Build] Copy actual source and rebuild
COPY src ./src
COPY build.rs ./build.rs
COPY proto ./proto
RUN cargo build --release && \
    # Copy binary out of the target directory to permanent location
    cp target/release/cniap_engine /usr/local/bin/cniap_engine

# ==============================================================================
# Stage 2: Runner (Debian Bookworm Slim - Secure & Observable)
# ==============================================================================
FROM debian:bookworm-slim AS runner

# [Security] OCI Labels for traceability
LABEL org.opencontainers.image.title="CNIAP Enterprise - Rust Analytics Engine"
LABEL org.opencontainers.image.description="High-performance analytics engine for network telemetry"
LABEL org.opencontainers.image.vendor="CNIAP"
LABEL org.opencontainers.image.version="2.3.0"
LABEL org.opencontainers.image.licenses="MIT"
LABEL security.owasp.compliance="Top10-2021"
LABEL security.asvs.level="L2"
LABEL security.zero-trust="enabled"
LABEL security.memory-safety="rust"

WORKDIR /app

# [Setup] Install necessary tools for healthcheck and runtime
RUN apt-get update && apt-get install -y --no-install-recommends \
    procps \
    curl \
    ca-certificates \
    gosu \
    && rm -rf /var/lib/apt/lists/*

# [Security] Create non-root user
RUN groupadd -r nonroot && useradd -r -g nonroot nonroot

# [Build] Copy binary from builder
COPY --from=builder /usr/local/bin/cniap_engine /app/campus_nms_engine
COPY engine_entrypoint.sh /app/entrypoint.sh
RUN chmod +x /app/entrypoint.sh

# [Networking] Expose HTTP port
EXPOSE 8090

# [Security] Run as root initially for CA injection, drop to nonroot in entrypoint
USER root

# [Production] Run the engine
ENTRYPOINT ["/app/entrypoint.sh", "/app/campus_nms_engine"]
