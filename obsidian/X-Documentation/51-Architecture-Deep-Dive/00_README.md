# Arsitektur Deep Dive - Master Index

> **Version**: 2.2.0  
> **Last Updated**: 17 Januari 2026  
> **Status**: ✅ Production Ready  
> **System**: CNIAP Enterprise v2.2.0

Direktori ini berisi dokumentasi arsitektur mendalam untuk setiap layer dan komponen sistem CNIAP. Dokumen ini menjelaskan bagaimana sistem bekerja secara internal, keputusan desain, dan pola arsitektur yang digunakan.

---

## Daftar Dokumen Arsitektur

### Layer Sistem

| No | Dokumen | Layer | Deskripsi |
| :--- | :--- | :--- | :--- |
| 01 | [System Overview](./01_System_Overview.md) | All | High-level architecture, C4 diagrams |
| 02 | [Backend Architecture](./02_Backend_Architecture.md) | Backend | FastAPI, Domain-Driven Design |
| 03 | [Frontend Architecture](./03_Frontend_Architecture.md) | Frontend | Next.js, React, State management |
| 04 | [Database Architecture](./04_Database_Architecture.md) | Data | PostgreSQL, Schema design, Indexing |
| 05 | [Go Engine Architecture](./05_Go_Engine_Architecture.md) | Engine | SNMP, RADIUS CoA, Worker pools |
| 06 | [Rust Engine Architecture](./06_Rust_Engine_Architecture.md) | Engine | NetFlow, Anomaly detection |

### Pola & Konsep

| No | Dokumen | Topik | Deskripsi |
| :--- | :--- | :--- | :--- |
| 07 | [Domain-Driven Design](./07_DDD_Implementation.md) | Pattern | Bounded contexts, Aggregates |
| 08 | [Event-Driven Architecture](./08_Event_Driven.md) | Pattern | RabbitMQ, Event sourcing |
| 09 | [Zero Trust Architecture](./09_Zero_Trust.md) | Security | Trust boundaries, Verification |
| 10 | [Observability Stack](./10_Observability_Stack.md) | Ops | Logging, Metrics, Tracing |

### Integrasi & Deployment

| No | Dokumen | Topik | Deskripsi |
| :--- | :--- | :--- | :--- |
| 11 | [Service Communication](./11_Service_Communication.md) | Integration | REST, gRPC, AMQP flows |
| 12 | [Deployment Architecture](./12_Deployment_Architecture.md) | Infra | Docker, Compose, Orchestration |
| 13 | [Security Architecture](./13_Security_Architecture.md) | Security | Auth, Encryption, Audit |

---

## Panduan Membaca

Setiap dokumen arsitektur memiliki struktur:

1.  **Context**: Mengapa arsitektur ini dipilih
2.  **Components**: Komponen dan tanggung jawabnya
3.  **Diagrams**: Visualisasi arsitektur (C4, Sequence, etc)
4.  **Data Flow**: Bagaimana data mengalir
5.  **Trade-offs**: Keputusan dan konsekuensinya
6.  **Evolution**: Rencana pengembangan ke depan

---

## Referensi Silang

*   [Feature Documentation](../50-Features/00_README.md) - Dokumentasi per fitur
*   [Engineering Reference](../99-Engineering-Reference/00_README.md) - Standar teknis
