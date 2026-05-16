# ADR-008: CNIAP Universal Icon Architecture (IBM Carbon Standard)

**Date:** 2026-05-15  
**Status:** ✅ APPROVED (UPGRADED)  
**Author:** Antigravity / engineer@sistem.id  
**Context:** Standardizing on a single icon library (IBM Carbon) for absolute consistency across Light and Dark modes.

---

## 1. Background & Problem Statement

CNIAP previously attempted a "Multi-Pillar" icon strategy (Phosphor for Nav, Carbon for Hardware, Lucide for Actions). While organized, this still introduced:
1. **Visual Friction**: Small differences in geometric "feel" between libraries.
2. **Maintenance Overhead**: Managing three separate icon dependencies and prop-types.
3. **Theming Ambiguity**: Inconsistent behavior of DuoTone icons during Light/Dark mode transitions.

## 2. The Universal Carbon Strategy (Full IBM)

To achieve "Industrial-Grade" visual integrity, CNIAP now mandates **IBM Carbon** as the sole icon provider for all UI contexts.

### Pillar 1: Universal Navigation & Management
- **Scope**: Sidebar, Header, Breadcrumbs.
- **Library**: `@carbon/icons-react`.
- **Constraint**: Rigid 22px/24px framing for stability.

### Pillar 2: Technical & Infrastructure
- **Scope**: NAS Inventory, Topology, Data Tables.
- **Library**: `@carbon/icons-react`.
- **Constraint**: Locked to IBM's 32px-based grid for maximum precision.

### Pillar 3: Actions & Operations
- **Scope**: Inline buttons, Modals, Triggers.
- **Library**: `@carbon/icons-react`.
- **Constraint**: Standardized sizing (16px) for high-density action bars.

---

## 3. Dual-Theme Compliance (Light & Dark)

The system must maintain 100% legibility in both themes:
- **Dark Mode**: High-contrast white/zinc-100 icons on deep surfaces.
- **Light Mode**: High-density charcoal/zinc-900 icons on clean surfaces.
- **Implementation**: Icons must use CSS-class-based coloring (e.g., `text-foreground/70`) instead of hardcoded hex values.

---

## 4. Implementation Rules

1. **Strict Importer**: All icons must be imported from `@carbon/icons-react`. No exceptions for Phosphor or Lucide in production.
2. **Prop Standards**: Components like `NavIcon` and `ActionIcon` must provide a consistent interface for Carbon components (handling `size` and `className` only).
3. **Semantic Mapping**: Use icons that match the "NOC Engineering" vocabulary (e.g., `Identification` instead of `User`).

---

## 5. Consequences

### Positive ✅
- **Total Consistency**: The UI feels like a single, cohesive industrial instrument.
- **Zero Jitter**: Standardized grid alignment across all library usages.
- **Optimized Bundle**: Single dependency allows for more efficient tree-shaking and caching.

### Negative ⚠️
- **Migration Debt**: Requires replacing all remaining Phosphor/Lucide icons in the feature modules.
- **Rigidness**: Some "playful" icons from Phosphor are lost, replaced by more formal alternatives.

---

## 6. Verification

- [ ] Audit all feature modules for non-Carbon imports.
- [ ] Verify Light/Dark mode contrast ratios (WCAG AAA standard).
- [ ] Ensure all `NavIcon` instances utilize `memo` for transition performance.

---
**Status:** Approved by Engineering Lead
**Ref:** CNIAP-ICON-TOTAL-CARBON-2026
