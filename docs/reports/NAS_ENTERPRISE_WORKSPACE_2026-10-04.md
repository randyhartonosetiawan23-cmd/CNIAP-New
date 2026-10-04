# NAS workspace map and enterprise finalization

Date: 2026-10-04

## Authoritative state

- Source: `/home/ict-sysadmin/cniap-project` on the CNIAP server.
- Frontend live image during this review: `cniap-v2-frontend-vite-candidate:9e5b7ee5`.
- This review updates original frontend files on that server. The changes are pending source changes, not a frontend rollout.
- Source backup before this pass: `/home/ict-sysadmin/cniap-backups/nas-enterprise-20261004/`.
- Prior pending NAS fixes are retained. Backend, Rust deployment, and unrelated work are separate.

## Workspace and component map

All component paths below are under `frontend/src/components/features/radius/nas/` unless specified otherwise.

| Workspace | Main components | Available functions | Decision/interaction contract |
| --- | --- | --- | --- |
| NAS registry | `src/app/radius/nas/page.tsx`, `NasControlHeader`, `NasObservabilityGrid`, `NasFilterPanel`, `NasTable`, `NasBulkActions` | Fleet KPIs, search, saved filters, flat/hierarchy view, cursor continuation, selection, refresh cadence, add/edit/delete, import/export | Distinguish loaded rows from registry totals; keep backend permission enforcement and frontend action gates; show export in-flight state and reject duplicate export requests |
| Add/Edit | `NasRegistrationModal`, `NasTabBar` | Services & Telemetry; Deployment Info; static IP/FQDN or DHCP/MAC discovery; RADIUS/SNMP configuration; parent controller; physical placement | Backend-aligned credential validation; preserve masked credentials; MAC error contributes to the core-tab error indicator; prevent dismissal during submit; retain dirty-edit confirmation |
| Import/Export | `NasImportModal`, `NasTabBar` | CSV/XLSX file selection, templates, duplicate policy, row results, partial-result retry, XLSX export | Valid file selection survives tab review; busy transfer locks dismissal and conflicting controls; export covers the complete registry rather than the current table filters |
| Detail host | `NasDetailModal`, `NasTabBar` | Seven detail sections; canonical detail plus live overlay; refresh cadence; sessions, RTT, throughput footer | Shared section heading/description, responsive dialog height, persistent footer, and consistent enabled/reachability vocabulary |
| Overview | `NasOverviewTab` | Identity, topology/parent role, service capabilities, channel freshness, resource and throughput evidence | Changing role preserves explicitly selected services; disabled capabilities remain disabled; numeric absence is not a measured zero |
| Interfaces | `NasNetworkTab` and interface transformations in `NasDetailModal` | Discovery, link/admin state, freshness, speed/utilization, counters, tags, monthly ledger and CSV | Discovery requires write permission; distinguish link state from sample freshness; ledger has loading/error/retry/empty states |
| Analytics | `NasIntelligenceTab` and flow freshness banner | NAS authentication/flow summaries; fleet-wide CoA metrics; throughput | Disclose fleet-wide versus per-NAS scope; expose flow freshness; keep missing metrics distinct from measured values |
| DNS | `NasDnsForensics` | Capability-aware DNS forensics, domain/log filtering, granularity, refresh/retry | Disabled, loading, failed, and empty results are separate states |
| Inventory | `NasInventoryTab` | Hardware/firmware, site/rack, credential posture, monitoring configuration, tags, descriptions and notes | Use semantic surfaces, bounded value wrapping, and accessible help; configuration values are not proof of current health |
| Logs | `NasOperationalEvents` | Authentication/accounting streams, polling, errors/retry, full audit navigation | Missing replies and framed addresses are explicitly not recorded; tabs link to panels; navigation retains `/cniap` base path |
| Audit & SLA | `NasDiagnosticAuditHeader`, `NasAuditTimeline`, `NasSlaPanel`, `NasServiceImpactPanel` | Current diagnosis, open incident, acknowledgement/manual resolution, paginated history, on-demand notes, availability windows, downstream impact | Current incident lookup is independent of history availability; diagnostics require canonical sample state; read-only operators retain evidence without mutations |
| Direct detail URL | `src/app/radius/nas/[id]/page.tsx` | Redirects to registry `?detail={id}` | Use the canonical detail workspace and theme-aware redirect state |

## Confirmed Audit & SLA rules

Traced through `frontend/src/hooks/useNasOutageData.ts`, `frontend/src/services/nas-outage-api.ts`, `backend/app/domains/radius/router.py`, and the observability outage schema/service.

1. Incident reads use `radius:read`; acknowledgement, resolution, overrides, and notes use `radius:write`.
2. Acknowledge applies to an open incident. Manual resolution is offered for open or acknowledged incidents, requires a nonempty note, and is not proof of probe recovery.
3. Mutation handlers reject pending/concurrent work as well as disabling controls. Notes follow the backend's 2,000-character limit.
4. The current-incident endpoint covers open and acknowledged records. A failed request is not interpreted as absence of an incident.
5. SLA availability counts **critical device outage incidents**, including active intervals clipped to the requested window. Noncritical audit records are not counted as device availability downtime.
6. Maintenance time is counted under the current backend policy. The frontend does not introduce a maintenance exclusion rule.
7. Downtime uses `total_downtime_seconds`; the rounded hours field is only a compatibility fallback.
8. Uptime retains the backend's three-decimal precision. Below-target registry values are labeled **Breached**, rather than **At Risk**.
9. Per-window allowance is `period_hours * 3600 * (1 - target / 100)`. Remaining/over-budget context is derived from this allowance and recorded downtime; the backend's SLA verdict remains authoritative.
10. MTTR/MTBF describe closed critical device outages. Missing statistics remain unavailable rather than zero.
11. Active elapsed duration is derived from `opened_at` and a client clock refreshed every ten seconds. It is a display estimate; server SLA calculations remain authoritative.
12. Incident-free history does not demonstrate continuous probe coverage. Empty service-impact records do not demonstrate downstream health.

## Import rules

The original server import service reports existing NAS records as skipped when duplicate skipping is enabled, or as row errors when it is disabled. Import is not an upsert of existing devices. Duplicate NAS names within one file are also row errors. Partial persistence is reported explicitly and does not imply an atomic rollback.

## Design and consistency decisions

- Shared surfaces, borders, spacing, section hierarchy, and neutral primary controls.
- Semantic status colors; Dawn uses darker text tones within the NAS workspace and all NAS dialog portals.
- Monospace is reserved primarily for identifiers, timestamps, counters, and technical values; incident narratives and notes use readable prose.
- No additional decorative gradients, glass layers, animated status treatments, or promotional dashboards were introduced.
- Audit history uses the detail workspace's main scroll area rather than an additional bounded nested scroller.
- Audit notes load on demand and show actor, action, timestamp, and recorded field-value changes.
- Retry actions recover the affected data source rather than requiring a workspace reload.

## Verification evidence

- Authoritative frontend lint: passed.
- Authoritative TypeScript check: passed.
- SHA-256 hashes for the running backend radius router, outage schemas, and outage/SLA service match the original server checkout used to verify the policy.
- Unit tests: **621 passed across 104 files**, including the final ICMP-capability regression.
- Browser cases: **12 passed** across desktop/mobile and Midnight/Dawn, using isolated mocked APIs.
  - Eight cases cover Add/Import/Export geometry and pending-transfer protection, history failure with current-incident visibility, audit note disclosure, SLA precision/budget, base-path navigation, and Dawn contrast.
  - Four additional cases navigate every detail section, asserting section headings, visible close controls, and absence of browser rendering errors.
- Dawn SLA text contrast failed at approximately **1.94:1** before the color fix; the browser regression passes the **4.5:1** threshold after it.
- Vite production build: passed via isolated browser preview output.
- Affected source files were read back and reviewed against server diffs; local mirrors were compared using Git content hashes.

Server evidence locations:

- `/tmp/cniap-nas-enterprise-preview-20261004/`
- `/tmp/cniap-nas-enterprise-browser-final-20261004/`
- `/tmp/cniap-nas-enterprise-browser-alltabs-20261004/`

`[NEEDS VERIFICATION]` Authenticated production UI/API behavior after a future frontend deployment. Browser fixtures validate client contracts and geometry, not production data coverage or the health of downstream devices. The current frontend image has not been replaced by this pass.
