# Adopt Three-Plane Architecture

<!-- 2026-07-20 / Update Management Plane framework / Next.js was replaced with Vite + React 19 / Documentation consistency / none -->

**Status:** Accepted

**Date:** 2026-10-20

**Deciders:** Randy Hartono Setiawan, Architecture Team

**Technical Story:** System architecture redesign for v2.0

## Context and Problem Statement

CNIAP v1.x used a traditional monolithic design where control logic, data ingestion, and management UI were tightly coupled. This created scalability bottlenecks and made independent scaling impossible.

We needed a clear separation of concerns that allows:
- Independent scaling of components
- Fault isolation (management plane failures shouldn't affect data plane)
- Technology specialization per plane

## Decision Drivers

* Performance requirements (100k+ flows/sec ingestion)
* High availability (99.9% uptime SLA)
* Security isolation (Zero Trust principles)
* Developer productivity (clear boundaries)
* Operational flexibility (scale components independently)

## Considered Options

* **Option 1:** Three-Plane Architecture (Management, Control, Data)
* **Option 2:** Microservices with Domain-Driven Design
* **Option 3:** Traditional MVC Monolith
* **Option 4:** Event-Driven Serverless

## Decision Outcome

Chosen option: **"Three-Plane Architecture"**, inspired by SDN (Software-Defined Networking), because:
- Natural fit for network management domain
- Clear separation: UI (Management) → Logic (Control) → Ingestion (Data)
- Proven pattern in enterprise networking
- Allows per-plane technology optimization

### Architecture Overview

```
Management Plane: Vite / React Frontend, Zabbix
      ↓ (HTTPS/WebSocket)
Control Plane: FastAPI, Policy Engine, AI/ML, TaskIQ
      ↓ (AMQP/gRPC)
Data Plane: Rust Engine (NetFlow), Go Engine (SNMP/eBPF), RADIUS
```

### Positive Consequences

* **Performance:** Data plane can scale independently (Rust 100k+ FPS)
* **Reliability:** Management plane failures don't affect authentication
* **Security:** Attack surface minimized per plane
* **Development:** Teams can work on planes independently

### Negative Consequences

* **Complexity:** More moving parts to orchestrate
* **Latency:** Cross-plane communication overhead
* **Operational:** Requires sophisticated deployment (Docker Compose, K8s)

## Pros and Cons of the Options

### Three-Plane Architecture

* ✅ Industry-proven pattern
* ✅ Clear separation of concerns
* ✅ Independent scaling
* ❌ Increased deployment complexity
* ❌ More infrastructure required

### Microservices DDD

* ✅ Fine-grained services
* ✅ Team autonomy
* ❌ Excessive fragmentation for single-team project
* ❌ Network overhead

### Monolith

* ✅ Simple deployment
* ✅ Lower latency
* ❌ Cannot meet performance requirements
* ❌ Single point of failure

## Links

* [Software-Defined Networking Principles](https://en.wikipedia.org/wiki/Software-defined_networking)
* [Architecture Overview](../../obsidian/X-Documentation/03-Architecture/01_System_Overview.md)
