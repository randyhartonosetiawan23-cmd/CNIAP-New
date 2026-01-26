# Architecture Decision Records

This directory contains Architecture Decision Records (ADRs) for CNIAP Enterprise.

## What is an ADR?

An Architecture Decision Record (ADR) captures an important architectural decision made along with its context and consequences.

## Format

Each ADR follows the [MADR](https://adr.github.io/madr/) format and includes:

1. **Title** - Short descriptive title
2. **Status** - Proposed, Accepted, Deprecated, Superseded
3. **Context** - The issue motivating this decision
4. **Decision** - The change being proposed or implemented
5. **Consequences** - Positive and negative outcomes

## Creating a New ADR

1. Copy `template.md` to a new file: `NNNN-title-with-dashes.md`
2. Fill in the template
3. Submit via Pull Request
4. Update status when accepted/rejected

## Index

| # | Title | Status | Date |
|---|-------|--------|------|
| [0000](0000-use-adr.md) | Use Architecture Decision Records | Accepted | 2025-09 |
| [0001](0001-three-plane-architecture.md) | Adopt Three-Plane Architecture | Accepted | 2025-10 |
| [0002](0002-ebpf-hardware-acceleration.md) | Hardware Acceleration with eBPF/XDP | Accepted | 2025-12 |
| [0003](0003-polyglot-multi-language.md) | Polyglot Multi-Language Architecture | Accepted | 2025-11 |
