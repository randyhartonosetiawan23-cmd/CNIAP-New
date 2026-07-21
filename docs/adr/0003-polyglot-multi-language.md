# Polyglot Multi-Language Architecture

<!-- 2026-07-20 / Update language and framework matrix / Align with actual versions (Python 3.14.5, Rust 2024, Go 1.26, Vite+React 19) / Documentation accuracy / none -->

**Status:** Accepted

**Date:** 2026-11-05

**Deciders:** Randy Hartono Setiawan, Engineering Team

**Technical Story:** Technology stack selection for v2.0 rewrite

## Context and Problem Statement

CNIAP v1.x was pure Python, which created trade-offs:
- High-level business logic was elegant
- Performance-critical paths (NetFlow ingestion, SNMP polling) were bottlenecks
- Single-language constraint limited tool selection

For v2.0, we needed to balance:
- Developer productivity (business logic)
- Raw performance (data plane)
- Concurrency (automation)
- Type safety (correctness)

## Decision Drivers

* **Performance Requirements:** 100k+ flows/sec, 1000+ devices polling
* **Developer Productivity:** FastAPI's async + Pydantic ecosystem
* **Type Safety:** Reduce runtime errors in production
* **Team Expertise:** Existing Python knowledge
* **Long-term Maintenance:** Modern, actively developed languages

## Considered Options

* **Option 1:** Polyglot (Python + Rust + Go + TypeScript)
* **Option 2:** Pure Python with performance libraries (Cython, PyPy)
* **Option 3:** Java/Spring Boot monorepo
* **Option 4:** Pure Go for everything

## Decision Outcome

Chosen option: **"Polyglot Multi-Language Architecture"**, with:

| Component | Language | Rationale |
|-----------|----------|-----------|
| **Control Plane** | Python 3.14.5 | FastAPI ecosystem, ML libraries, rapid iteration |
| **Data Plane - Analytics** | Rust (2024 Edition) | Zero-cost abstractions, memory safety, 100k+ FPS |
| **Data Plane - Automation** | Go 1.26 | Concurrency (goroutines), SNMP ecosystem, eBPF support |
| **Management Plane** | TypeScript (Vite + React 19) | Type-safe UI, React 19 SPA ecosystem |

### Architectural Boundaries

```
Frontend (TypeScript) ←→ Backend (Python) ←→ Engines (Rust, Go)
     HTTP/WS               FastAPI              RabbitMQ/gRPC
```

### Positive Consequences

* **Performance:** Rust achieves 100k+ FPS NetFlow ingestion
* **Concurrency:** Go handles 1000+ devices polling in <10s
* **Productivity:** Python FastAPI for business logic iteration
* **Type Safety:** TypeScript + Pydantic v2 + Rust/Go compiler checks

### Negative Consequences

* **Complexity:** 4 languages to maintain
* **Build System:** Multiple toolchains (uv, cargo, go, pnpm)
* **Hiring:** Requires polyglot engineers
* **Debugging:** Cross-language stack traces

## Pros and Cons of the Options

### Polyglot

* ✅ Right tool for right job
* ✅ Maximum performance where needed
* ✅ Proven by industry (Cloudflare, Dropbox)
* ❌ Increased complexity
* ❌ More tooling required

### Pure Python

* ✅ Single language
* ✅ Team expertise
* ❌ Cannot meet performance requirements
* ❌ GIL limits concurrency

### Java/Spring

* ✅ Enterprise-grade ecosystem
* ✅ Type safety
* ❌ Heavy JVM footprint
* ❌ Slower iteration than Python

### Pure Go

* ✅ Simple deployment (single binary)
* ✅ Good concurrency
* ❌ Weaker ML/analytics ecosystem
* ❌ Less expressive than Python for business logic

## Performance Validation

Benchmarks validating the polyglot choice:

| Task | Python (v1) | Rust (v2) | Go (v2) | Improvement |
|------|-------------|-----------|---------|-------------|
| NetFlow ingestion | 5k FPS | 100k+ FPS | - | **20x** |
| SNMP polling (1000 devices) | 120s | - | <10s | **12x** |
| API response time | 150ms | - | - | Baseline |

## Links

* [The Polyglot Paradox](https://martinfowler.com/articles/polyglot-programming.html)
* [System Architecture](../../obsidian/X-Documentation/03-Architecture/01_System_Overview.md)
