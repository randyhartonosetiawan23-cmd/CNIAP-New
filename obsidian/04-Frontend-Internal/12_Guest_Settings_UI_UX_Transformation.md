# Guest Settings UI/UX Transformation (2026)

## Overview & Architecture Parity

In order to achieve strict operational consistency across the CNIAP NOC-grade interfaces, we completed an end-to-end alignment of the **Guest Auto-Registration Settings** modal in the **Guest Accounts Workspace** (`/radius/guests`). This alignment ensures that administrators have a unified visual grammar, interaction model, and performance footprint.

### Key realignments implemented:
1. **Modal Refactoring**: Replaced the generic and inconsistent `Modal` component with the standard `Dialog` and `DialogContent` wrappers, configured with the signature WinBox-style title bar and dark color accents.
2. **Industrial Field System**: Integrated the `IndustrialField` component to structure all settings fields. Added descriptive tooltips for profile assignments, bandwidth constraints, and retention configurations to eliminate operational ambiguity.
3. **Casing and Casing Guidelines Compliance**: Sanctified all labels and descriptions to sentence case (e.g., "Default profile group", "Allow guest access") to meet visual standards.
4. **Checkbox Standardization**: Swapped out iOS-style toggle switches for clean, flat `Checkbox` controls with semantic zinc hover states and dark-checked fills, reinforcing the technical look and feel.
5. **WinBox Actions Layout**: Standardized modal actions into a uniform `Cancel`, `Apply`, and `OK` layout with custom click-handling, dirty-state checks, and async propagation.
6. **Dynamic Hotspot-API Integration**: Solved the dynamic password credential mismatch by returning the dynamically configured guest password from the backend `/guest/register-mac` endpoint inside the `GuestMACRegisterResponse` and updating `login.html` to consume it.
7. **Bypass Fallback Elimination**: Removed the automatic login form submission fallback inside `login.html`'s error handling path. Rejections from the backend (such as when `enable_guest_access` is disabled) are now strictly displayed as failures, blocking unauthorized login propagation.

---

## 6-Layer Analysis Verification

### 1. Architecture Layer
- **Parity**: The transition preserves the single-page application model where settings exist under a unified client state inside the page.
- **State Integrity**: Configuration state changes are tracked via local state inside the subcomponent, preventing unwanted page-level rerenders during active editing.

### 2. Integration Layer
- **Parity**: Integrates cleanly with the backend `/hotspot/portal/config` REST endpoints.
- **Asynchronous Execution**: Errors are propagated back to the child component to prevent the settings sheet from closing on connection failure.
- **Credential Alignment**: The captive portal template (`login.html`) dynamically retrieves and fills `DOMElements.passwordField.value` from the `register-mac` JSON response payload. This ensures login credentials match the dynamic backend guest password settings even if they are changed in the CNIAP UI.

### 3. Functional Layer
- **Parity**: Ensures that guest parameters (including bandwidth/quota overrides and the guest profile group) are validated, saved in settings, and assigned dynamically during device registration.

### 4. Redundancy Layer
- **Parity**: Centered settings controls within `GuestConfigModalContent`, removing manual and duplicated input layouts in the parent.

### 5. Consistency Layer
- **Parity**: Aligned button dimensions (`h-7`, `text-[10px]`), panel colors, and border widths with other configurations like `UserConfigModal`.

### 6. Scalability Layer
- **Parity**: Zero typecheck warnings and fully optimized browser performance.

---

### 7. API Routing Conflict Resolution
- **Issue**: Stacked decorators (`@router.patch` and `@router.put`) on the same FastAPI handler function resulted in Starlette routing mismatch conflicts, leading to `405 Method Not Allowed` errors when updating guest settings.
- **Resolution**: Separated stacked decorators in `backend/app/domains/hotspot/router.py` into distinct endpoints (`update_portal_config_patch` and `update_portal_config_put`) that call the shared handler.

### 8. Checkbox Controlled State Normalization
- **Issue**: Async config load caused the checkbox `checked` prop to transition from `undefined` to boolean values, triggering React console warnings regarding uncontrolled-to-controlled state changes.
- **Resolution**: Normalized the `checked` prop internally within `src/components/ui/Checkbox.tsx` using `checked ?? false`.

---

*Verified operational state: 2026-05-20*
*Audit Status: 🟢 COMPLETED AND RESOLVED*
