# ADR-008: CNIAP Icon Architecture & Contextual System

**Date:** 2026-05-14  
**Status:** ✅ APPROVED  
**Author:** Antigravity / engineer@sistem.id  
**Context:** Standardizing the "Three Pillar" icon strategy for CNIAP Enterprise.

---

## 1. Background & Problem Statement

CNIAP v3.0 previously used a mix of `@tabler/icons-react` and `lucide-react` without a strict contextual boundary. This resulted in:
1. **Visual Inconsistency**: Differing stroke widths (2px vs 1.5px) and design philosophies.
2. **Cognitive Overload**: The user cannot distinguish between "Navigation", "Technical Data", and "Generic Actions" at a glance.
3. **Architecture Gap**: The UI didn't reflect the underlying **Triad Architecture** (Python Orchestrator / Go Control Plane / Rust Data Plane).

## 2. The Five Pillar Strategy (Modular)

To align the UI with the system's "Task Division", we implement a modular directory-based icon system in `@/components/ui/icons/`.

### Pillar 1: Orchestration & Navigation (Phosphor DuoTone)
- **Engine Reference**: Orchestration Core (Python/FastAPI).
- **Scope**: Sidebar Navigation, Top-level management.
- **Tuning**: Weight: `duotone`, Size: `20`.

### Pillar 2: Hardware & Infrastructure (IBM Carbon)
- **Engine Reference**: Data Plane Core (Rust/SNMP).
- **Scope**: Physical entities (Router, Switch), Technical components.
- **Tuning**: Locked to grid (16px/20px).

### Pillar 3: Control & Operations (Lucide)
- **Engine Reference**: Control Plane Core (Go/CoA).
- **Scope**: Interactive buttons, Generic triggers.
- **Tuning**: Mandatory `strokeWidth={1.5}`.

### Pillar 4: Manufacturer Branding (VendorIcon)
- **Scope**: Vendor logos (MikroTik, Cisco, Ubiquiti).
- **Rationale**: Elevates Asset Inventory to NOC-grade professional branding.

### Pillar 5: Semantic Health (StatusIcon)
- **Scope**: Live status, Connectivity health, Pulse animations.
- **Rationale**: Centralizes all health-related UI logic and animations.

---

## 3. Decision Matrix

| Context | Icon Component | Library/Logic |
|---------|----------------|---------------|
| **Sidebar Nav** | `NavIcon` | Phosphor DuoTone |
| **Asset Type** | `HardwareIcon` | IBM Carbon |
| **Manufacturer** | `VendorIcon` | Mapping + Carbon |
| **Health State** | `StatusIcon` | Semantic Logic |
| **User Actions** | `ActionIcon` | Lucide (1.5px) |

---

## 4. Implementation Rules (Modular)

All icons must be imported from `@/components/ui/icons`:

1. `<NavIcon icon={Icon} />`: Forces DuoTone and centralized sizing.
2. `<HardwareIcon icon={Icon} />`: Precise grid alignment.
3. `<ActionIcon icon={Icon} />`: Sharp 1.5px strokes.
4. `<VendorIcon vendor="MikroTik" />`: Automatic logo mapping.
5. `<StatusIcon status="operational" pulse />`: Standardized health pulse.

---

## 5. Consequences

### Positive ✅
- **Visual Parity**: CNIAP now feels like an industrial-grade NMS (Cisco/Datadog level).
- **Mental Mapping**: Users instinctively know that a DuoTone icon means "Change Room" and a sharp Carbon icon means "Inspect Hardware".
- **Maintainability**: Centralized tuning in `Icon.tsx`.

### Negative ⚠️
- **Bundle Size**: Requires loading three small icon libraries instead of one.
- **Migration Effort**: Requires updating ~40+ pages and `navigation.config.ts`.
- **Learning Curve**: Developers must follow the decision matrix rather than picking random icons.

---

## 6. Verification

- [ ] `tsc --noEmit` validation for new Icon types.
- [ ] Visual audit of Sidebar vs Table row density.
- [ ] Verification of `strokeWidth={1.5}` parity between Lucide and Carbon.

---
**Status:** Approved by Engineering Lead
**Ref:** CNIAP-ICON-GOVERNANCE-2026
