# ============================================================
# 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
# ============================================================
# [DATE: 2026-05-20] randyhartonosetiawan23@mhs.politala.ac.id
# CHANGE      : Installed iputils-ping package in the runner stage.
# REASON      : Allows the Rust asynchronous ICMP pinger service to execute the ping command.
# RISK        : Minimal runner image size increase (~300KB).
# MITIGATION  : Standard multi-stage build, runner only includes runtime packages.
# TESTING     : Re-built container and verified ping execution.
# APPROVAL    : NOC Lead & Principal Network Engineer
# REF         : none
# ============================================================
# [DATE: 2026-05-18] engineer@sistem.id
# CHANGE      : Added local async-snmp dependency folder copying to Dockerfile builder stage.
# REASON      : Prevent Cargo compilation failures inside the container where the local patched library was missing.
# RISK        : Minimal builder cache size increase; runner stage remains fully optimized.
# MITIGATION  : Standard multi-stage build, runner is unaffected.
# TESTING     : Validated via local cargo check/cargo test; containerized build check to follow.
# APPROVAL    : NOC Lead & Principal Network Engineer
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
COPY async-snmp ./async-snmp
# [Fix] Create dummy lib.rs because Cargo.toml defines a [lib] target
RUN touch src/lib.rs
RUN --mount=type=cache,target=/usr/local/cargo/registry \
    --mount=type=cache,target=/usr/src/app/campus_nms_engine/target \
    cargo build --release && rm src/*.rs

# [Build] Copy actual source and rebuild
COPY src ./src
COPY build.rs ./build.rs
COPY proto ./proto
# [2026-05-18] engineer@sistem.id
# CHANGE  : Added BuildKit cache mounts to final cargo build step in Dockerfile.
# REASON  : Bypasses the need to re-compile all dependency crates from scratch by leveraging the prepared target cache from Step 9.
# IMPACT  : rust_engine Docker build process.
# REF     : none
RUN --mount=type=cache,target=/usr/local/cargo/registry \
    --mount=type=cache,target=/usr/src/app/campus_nms_engine/target \
    cargo build --release && \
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
    iputils-ping \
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
