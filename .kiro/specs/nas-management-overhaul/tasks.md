# Tasks: NAS Management UI/UX Overhaul (Frontend Only)

## Task List

- [x] 1. Fix NasControlHeader — refresh spinner, button labels, filter badge, search breakpoint
  - Add `isRefreshing` prop and animate Refresh icon with `animate-spin` when refreshing
  - Add visible text labels for Refresh, Export, and Import buttons on `sm:` screens
  - Change Import button tooltip to "Batch Import NAS"
  - Add active filter count badge on "Filter parameters" button
  - Add `md:w-64` breakpoint to search input between `w-48` and `lg:w-80`
  - **Files:** `frontend/src/components/features/radius/nas/NasControlHeader.tsx`, `frontend/src/app/radius/nas/page.tsx`

- [x] 2. Fix NasObservabilityGrid — responsive grid, sparkline zero-state, semantic labels
  - Add `md:grid-cols-3` breakpoint to the grid container
  - Render sparkline as flat baseline when all values are 0 (remove `sparklineData.some(v => v !== 0)` guard)
  - Rename "System Alerts" widget title to "Degraded Nodes"
  - Add `online/total` sub-info to "Total NAS Assets" widget
  - Change traffic change badge color from rose to amber when value is negative
  - **Files:** `frontend/src/components/features/radius/nas/NasObservabilityGrid.tsx`

- [x] 3. Fix NasFilterPanel — fixed positioning, Escape/outside-click close, relevant sites only
  - Change panel positioning from `absolute top-16` to `fixed top-[80px]` with backdrop overlay
  - Add `useEffect` with `keydown` listener to close on `Escape`
  - Add semi-transparent backdrop div that closes panel on click
  - Filter site list to only show sites that have at least one NAS in `nasList`
  - Show "No sites with registered NAS" when filtered site list is empty
  - Rename "Apply Filters" button to "Close" since filters are already live
  - Pass `nasList` prop to `NasFilterPanel` for site filtering
  - **Files:** `frontend/src/components/features/radius/nas/NasFilterPanel.tsx`, `frontend/src/app/radius/nas/page.tsx`

- [x] 4. Fix NasBulkActions — fixed positioning, Escape key, delete confirmation count
  - Change `sticky bottom-0` to `fixed bottom-0 left-0 right-0` with proper z-index
  - Add `useEffect` with `keydown` listener to clear selection on `Escape`
  - Update "Decommission node" button label to show count: "Decommission {n} node(s)"
  - **Files:** `frontend/src/components/features/radius/nas/NasBulkActions.tsx`

- [x] 5. Fix NasTable — empty state, remove redundant Lock column, fix traffic units, pagination footer
  - Add empty state component when `data.length === 0 && !loading`: show server icon, "No NAS registered" message, and "Add NAS" CTA button
  - Add filtered empty state when `data.length === 0 && !loading && hasActiveFilters`: show "No NAS matches current filters" with "Clear Filters" button
  - Remove the "Lock" column group from `columns` definition (redundant with Status column)
  - Fix traffic unit labels: `Gb` → `Gbps`, `Mb` → `Mbps`
  - Add hover `ExternalLink` icon cue next to NAS name in Identity cell
  - Hide page size selector in footer when `hidePagination === true`
  - Add `onAddNas` and `hasActiveFilters` / `onClearFilters` props
  - **Files:** `frontend/src/components/features/radius/nas/NasTable.tsx`, `frontend/src/app/radius/nas/page.tsx`

- [x] 6. Fix NasDetailModal — max-height, distinct tab icons, analytics guard, remove cursor-move, status bar pulse
  - Change modal height from fixed `h-[600px]` to `max-h-[90vh]` with `overflow-hidden`
  - Replace duplicate `IconHistory` on "Operational Logs" tab with `IconClipboardList`
  - Replace `IconHistory` on "Network Analytics" tab with `IconChartLine`
  - Add `enabled: !!nas?.id` guard to `useNasAnalytics` hook call
  - Remove `cursor-move` class from title bar
  - Make status bar pulse indicator conditional on `nas.is_online === true`
  - Add skeleton loader in "Operational Logs" tab panel while loading
  - **Files:** `frontend/src/components/features/radius/nas/NasDetailModal.tsx`

- [x] 7. Fix NasRegistrationModal — button semantics, unsaved changes guard, single useEffect, complete vendor list
  - Reorder and relabel footer buttons: "Cancel" | "Apply" (save without close) | "OK" (save and close)
  - Add `isDirty` state tracking (`formData !== initialData`) and show confirmation dialog on Cancel/X when dirty
  - Merge two `useEffect` hooks into one that handles all resets when `isOpen` changes
  - Add missing `hp` and `fortinet` SelectItems to Vendor Profile dropdown
  - Fix custom type reset: when switching back from "Manual entry" to a standard vendor, clear custom input and set `isCustomType = false`
  - Remove `cursor-move` class from title bar
  - **Files:** `frontend/src/components/features/radius/nas/NasRegistrationModal.tsx`

- [x] 8. Fix NasImportModal — real drag-and-drop, state reset on close, use useTabs hook
  - Add `onDragOver`, `onDragEnter`, `onDragLeave`, `onDrop` handlers to the upload area div
  - Validate dropped file format (`.csv` / `.xlsx`) in `onDrop` handler
  - Add visual drag-active state (different border/background) via `isDragging` state
  - Reset `file` state to `null` when switching away from import tab after successful import
  - Reset all local state (file, result, activeTab) when modal closes (`isOpen` changes to false)
  - Replace local `activeTab` state with `useTabs` hook for consistency
  - **Files:** `frontend/src/components/features/radius/nas/NasImportModal.tsx`

- [x] 9. Fix NasMonitoringPanel — migrate from lucide-react to @tabler/icons-react
  - Replace `Activity` → `IconActivity`, `Zap` → `IconBolt`, `Server` → `IconServer`, `Shield` → `IconShield`, `Database` → `IconDatabase`, `Network` → `IconNetwork` from `@tabler/icons-react`
  - Remove `lucide-react` import entirely from `NasMonitoringPanel.tsx`
  - Verify icon sizes and className props are preserved after migration
  - **Files:** `frontend/src/components/features/radius/nas/NasMonitoringPanel.tsx`
