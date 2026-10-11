// [DATE: 2026-09-23] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Migrate all hardcoded zinc-* tokens to semantic enterprise surface and text tokens in filter drawer.
// REASON  : Filter panel used zinc-950/800/500 hardcodes that break under Dawn (light) theme and diverge from shared border/surface system.
// IMPACT  : NAS filter drawer backdrop, header, section icons, option dots, labels, and footer strip presentation only; filter logic unchanged.
// REF     : NAS-UIX-POLISH-ENTERPRISE-2026-09-23
//
// CHANGE  : Align NAS filter selection states with the neutral enterprise action scale.
// REASON  : Filter buttons used blue as a generic active treatment, competing with telemetry semantics.
// IMPACT  : Filter drawer surfaces, focus states, and selected-state contrast only; filtering logic remains unchanged.
// REF     : UI-UX-NAS-BASELINE-2026-09-18

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Remove physical hover and press transforms from enterprise interactions.
// REASON  : Scale and rotate utilities caused layout jitter and inconsistent control affordances.
// IMPACT  : Frontend interaction presentation only; handlers, state, and data flows remain unchanged.
// REF     : UI-INTERACTION-STABILITY-2026-09-17

// [2026-05-17] engineer@sistem.id
// CHANGE : Swapped Tabler icons for IBM Carbon icons.
// REASON : Satisfy user requirements for premium IBM Carbon aesthetics and avoid styling mismatch.
// IMPACT : NAS operational filter panel aesthetics.
// REF : none

// [2026-05-25] engineer@sistem.id
// CHANGE : Refined NAS filter panel hierarchy, active-state chips, and action footer for NOC/Admin scanning.
// REASON : Make filters faster to read and reduce the visual noise of the current technical panel.
// IMPACT : NAS filter panel UX and operator filtering speed.
// REF : NAS-ENTERPRISE-FILTER-PANEL-2026-05-25

// [2026-05-25] Codex
// CHANGE : Rebalanced filter labels, option ordering, and empty states to read more like an operational control panel.
// REASON : Make the filter drawer easier to scan and closer to the language NOC/admin users actually use.
// IMPACT : NasFilterPanel layout, option copy, and filter summary.
// REF : NAS-FILTER-PANEL-POLISH-2026-05-25

"use client";

import { useMemo } from 'react';
import { OperationalFilterDrawer } from '@/components/ui/OperationalFilterDrawer';
import { SessionFilterSelect } from '../sessions/SessionTableToolbar';
import { cn } from '@/lib/utils';
import { 
 BareMetalServer as Device, 
 Map as MapPin, 
 Timer,
 Warning as AlertCircle,
 ArrowUpRight,
 RecentlyViewed
} from '@/lib/icons/carbon';
import type { NasAuthBucket, NasHealthBucket, NasInventoryFilters, NasInventoryStatus, NasLatencyBucket, NasPollingBucket, NasSeenBucket, NasTrafficBucket } from '../nas-inventory.types';

interface NasFilterPanelProps {
 isOpen: boolean;
 onClose: () => void;
 filters: NasInventoryFilters;
 onFiltersChange: (filters: NasInventoryFilters) => void;
 sites: { id: number; name: string }[];
 nasList: { site_id: number | null; vendor: string | null }[];
}

export function NasFilterPanel({ isOpen, onClose, filters, onFiltersChange, sites, nasList }: NasFilterPanelProps) {
 // [2026-08-21] [randyhartonosetiawan23@mhs.politala.ac.id]
 // CHANGE  : Full dialog semantics — focus move, Tab trap, Escape, restore.
 // REASON  : The drawer previously only handled Escape; keyboard and screen
 //           reader users had no focus containment or restoration.
 // IMPACT  : NasFilterPanel accessibility (WCAG 2.2 dialog pattern).
 // REF     : NAS-FILTER-PANEL-A11Y-2026-08-21

 const activeSiteIds = useMemo(() => {
 return new Set(nasList.map((n) => n.site_id).filter(Boolean));
 }, [nasList]);

 const facetCounts = useMemo(() => {
    const vendorCounts: Record<string, number> = {};
    const siteCounts: Record<string, number> = {};
    const statusCounts: Record<NasInventoryStatus, number> = {
      operational: 0,
      warning: 0,
      critical: 0,
      offline: 0,
      maintenance: 0,
      unmanaged: 0,
    };

    for (const n of nasList) {
      if (n.vendor) {
        const v = n.vendor.toLowerCase();
        vendorCounts[v] = (vendorCounts[v] || 0) + 1;
      }
      if (n.site_id) {
        const s = String(n.site_id);
        siteCounts[s] = (siteCounts[s] || 0) + 1;
      }
      const raw = n as { is_online?: boolean; is_enabled?: boolean };
      if (raw.is_online === false && raw.is_enabled !== false) {
        statusCounts.offline++;
      } else if (raw.is_enabled === false) {
        statusCounts.warning++;
      } else {
        statusCounts.operational++;
      }
    }

    return { vendorCounts, siteCounts, statusCounts };
  }, [nasList]);

 const vendorOptions = useMemo(() => {
 const vendors = new Set<string>();
 for (const n of nasList) {
 if (n.vendor) vendors.add(n.vendor.toLowerCase());
 }
 return Array.from(vendors).sort();
 }, [nasList]);

 const toggleStatus = (status: NasInventoryStatus) => {
 const newStatuses = filters.statuses.includes(status)
 ? filters.statuses.filter(s => s !== status)
 : [...filters.statuses, status];
 onFiltersChange({ ...filters, statuses: newStatuses });
 };

 const toggleVendor = (vendor: string) => {
 const newVendors = filters.vendors.includes(vendor)
 ? filters.vendors.filter(v => v !== vendor)
 : [...filters.vendors, vendor];
 onFiltersChange({ ...filters, vendors: newVendors });
 };

 const toggleSite = (siteId: string) => {
 const newZones = filters.zones.includes(siteId)
 ? filters.zones.filter(z => z !== siteId)
 : [...filters.zones, siteId];
 onFiltersChange({ ...filters, zones: newZones });
 };

 const clearFilters = () => {
 onFiltersChange({
 ...filters,
 statuses: [],
 vendors: [],
 zones: [],
 healthStates: [],
 pollingStates: [],
 authStates: [],
 latencyBuckets: [],
 trafficBuckets: [],
 lastSeenBuckets: [],
 registry: { siteId: null, enabled: 'any', monitored: 'any', capability: null, deviceRole: null },
 });
 };

 const filteredSites = useMemo(() => {
 return sites
 .filter((s) => activeSiteIds.has(s.id))
 .slice()
 .sort((a, b) => a.name.localeCompare(b.name));
 }, [activeSiteIds, sites]);

 const activeFilterCount = useMemo(() => {
 const reg = filters.registry;
 return [
 filters.statuses.length > 0,
 filters.vendors.length > 0,
 filters.zones.length > 0,
 filters.healthStates.length > 0,
 filters.pollingStates.length > 0,
 filters.authStates.length > 0,
 filters.latencyBuckets.length > 0,
 filters.trafficBuckets.length > 0,
 filters.lastSeenBuckets.length > 0,
 reg.siteId !== null || reg.enabled !== 'any' || reg.monitored !== 'any' || reg.capability !== null || reg.deviceRole !== null,
 ].filter(Boolean).length;
 }, [
 filters.statuses.length,
 filters.vendors.length,
 filters.zones.length,
 filters.healthStates.length,
 filters.pollingStates.length,
 filters.authStates.length,
 filters.latencyBuckets.length,
 filters.trafficBuckets.length,
 filters.lastSeenBuckets.length,
 filters.registry,
 ]);

 const hasActiveFilters = activeFilterCount > 0;
 const statusLabels: Record<NasInventoryStatus, string> = {
 operational: 'Operational',
 warning: 'Warning',
 critical: 'Critical',
 offline: 'Offline',
 maintenance: 'Maintenance',
 unmanaged: 'Unmanaged',
 };
 const vendorLabel = (v: string) => v.charAt(0).toUpperCase() + v.slice(1);
 const healthLabels: Record<NasHealthBucket, string> = {
 healthy: 'Healthy',
 warning: 'Warning',
 critical: 'Critical',
 offline: 'Offline',
 unknown: 'Unknown',
 };
 const pollingLabels: Record<NasPollingBucket, string> = {
 fresh: 'Fresh',
 recent: 'Recent',
 stale: 'Stale',
 expired: 'Expired',
 unknown: 'Unknown',
 };
 const authLabels: Record<NasAuthBucket, string> = {
 secure: 'Secure',
 mixed: 'Mixed',
 legacy: 'Legacy',
 unknown: 'Unknown',
 };
 const latencyLabels: Record<NasLatencyBucket, string> = {
 low: 'Low',
 moderate: 'Moderate',
 high: 'High',
 critical: 'Critical',
 unknown: 'Unknown',
 };
 const trafficLabels: Record<NasTrafficBucket, string> = {
 light: 'Light',
 moderate: 'Moderate',
 heavy: 'Heavy',
 unknown: 'Unknown',
 };
 const seenLabels: Record<NasSeenBucket, string> = {
 fresh: 'Fresh',
 recent: 'Recent',
 stale: 'Stale',
 expired: 'Expired',
 unknown: 'Unknown',
 };

 if (!isOpen) return null;

 return (
 <OperationalFilterDrawer open={isOpen} onOpenChange={value=>{if(!value)onClose();}} title="Filter NAS inventory" description="Narrow loaded rows or query the server registry. Changes apply immediately; resetting these filters preserves the table search." count={activeFilterCount} hasFilters={hasActiveFilters} onReset={clearFilters}>
 <div className="space-y-5 [&_section]:space-y-3 [&_button]:min-h-9 [&_select]:h-9">
 <section className="space-y-3">
 <div className="flex items-center gap-2 text-muted-foreground">
 <Timer size={14} />
 <span className="text-[10px] font-bold tracking-[0.08em]">Operational state</span>
 </div>
 <div className="grid grid-cols-2 gap-2">
 {(['operational', 'warning', 'critical', 'offline'] as NasInventoryStatus[]).map((status) => {
 const active = filters.statuses.includes(status);
 return (
 <button
 key={status}
 type="button"
 onClick={() => toggleStatus(status)}
 aria-pressed={active}
 className={cn(
  "px-3 py-2 text-[11px] font-medium transition-colors border text-left rounded-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
 active
  ? "bg-surface-highlight border-border-strong text-foreground font-semibold"
  : "bg-surface-1 border-border text-muted-foreground hover:border-border-strong hover:text-foreground"
 )}
 >
 <div className="flex items-center justify-between gap-1">
 <span>{statusLabels[status]}</span>
 <span className="text-[10px] font-mono tabular-nums text-muted-foreground">
 {facetCounts.statusCounts[status] ?? 0}
 </span>
 </div>
 </button>
 );
 })}
 </div>
 </section>

 <section className="space-y-3">
 <div className="flex items-center gap-2 text-muted-foreground">
 <Device size={12} />
 <span className="text-[10px] font-bold tracking-[0.08em]">Hardware vendor</span>
 </div>
 <div className="grid grid-cols-2 gap-2">
 {vendorOptions.length === 0 ? (
 <span className="text-[10px] text-muted-foreground/50 col-span-2">No vendor data</span>
 ) : (
 vendorOptions.map((vendor) => {
 const active = filters.vendors.includes(vendor);
 return (
 <button
 key={vendor}
 type="button"
 onClick={() => toggleVendor(vendor)}
 aria-pressed={active}
 className={cn(
  "px-3 py-2 text-[11px] font-medium transition-colors border text-left rounded-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
 active
  ? "bg-surface-highlight border-border-strong text-foreground font-semibold"
  : "bg-surface-1 border-border text-muted-foreground hover:border-border-strong hover:text-foreground"
 )}
 >
 <div className="flex items-center justify-between gap-1">
 <span className="truncate">{vendorLabel(vendor)}</span>
 <span className="text-[10px] font-mono tabular-nums text-muted-foreground shrink-0">
 {facetCounts.vendorCounts[vendor] ?? 0}
 </span>
 </div>
 </button>
 );
 })
 )}
 </div>
 </section>

  <section className="space-y-3">
  <div className="flex items-center gap-2 text-muted-foreground">
  <Timer size={14} />
  <span className="text-[10px] font-bold tracking-[0.08em]">Telemetry health</span>
 </div>
 <div className="grid grid-cols-2 gap-2">
 {(['healthy', 'warning', 'critical', 'offline', 'unknown'] as NasHealthBucket[]).map((value) => {
 const active = filters.healthStates.includes(value);
 return (
 <button
 key={value}
 type="button"
 onClick={() => onFiltersChange({
 ...filters,
 healthStates: active
 ? filters.healthStates.filter((item) => item !== value)
 : [...filters.healthStates, value],
 })}
 aria-pressed={active}
 className={cn(
  "px-3 py-2 text-[11px] font-medium transition-colors border text-left rounded-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
 active
  ? "bg-surface-highlight border-border-strong text-foreground"
  : "bg-surface-1 border-border text-muted-foreground hover:border-border-strong hover:text-foreground"
 )}
 >
 <span className="flex items-center justify-between gap-2">
 <span className="block">{healthLabels[value]}</span>
 <span className={cn("inline-flex h-1.5 w-1.5 rounded-full", value === 'healthy' ? 'bg-emerald-500' : value === 'warning' ? 'bg-amber-500' : value === 'critical' ? 'bg-rose-500' : value === 'offline' ? 'bg-muted-foreground' : 'bg-border', active ? 'opacity-100' : 'opacity-40')} />
 </span>
 </button>
 );
 })}
 </div>
 </section>

  <section className="space-y-3">
  <div className="flex items-center gap-2 text-muted-foreground">
  <Timer size={14} />
  <span className="text-[10px] font-bold tracking-[0.08em]">Poll freshness</span>
 </div>
 <div className="grid grid-cols-2 gap-2">
 {(['fresh', 'recent', 'stale', 'expired', 'unknown'] as NasPollingBucket[]).map((value) => {
 const active = filters.pollingStates.includes(value);
 return (
 <button
 key={value}
 type="button"
 onClick={() => onFiltersChange({
 ...filters,
 pollingStates: active
 ? filters.pollingStates.filter((item) => item !== value)
 : [...filters.pollingStates, value],
 })}
 aria-pressed={active}
 className={cn(
  "px-3 py-2 text-[11px] font-medium transition-colors border text-left rounded-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
 active
  ? "bg-surface-highlight border-border-strong text-foreground"
  : "bg-surface-1 border-border text-muted-foreground hover:border-border-strong hover:text-foreground"
 )}
 >
 <span className="flex items-center justify-between gap-2">
 <span className="block">{pollingLabels[value]}</span>
 <span className={cn("inline-flex h-1.5 w-1.5 rounded-full", value === 'fresh' ? 'bg-emerald-500' : value === 'recent' ? 'bg-blue-500' : value === 'stale' ? 'bg-amber-500' : value === 'expired' ? 'bg-rose-500' : 'bg-border', active ? 'opacity-100' : 'opacity-40')} />
 </span>
 </button>
 );
 })}
 </div>
 </section>

  <section className="space-y-3">
  <div className="flex items-center gap-2 text-muted-foreground">
  <Device size={12} />
  <span className="text-[10px] font-bold tracking-[0.08em]">Security posture</span>
 </div>
 <div className="grid grid-cols-2 gap-2">
 {(['secure', 'mixed', 'legacy', 'unknown'] as NasAuthBucket[]).map((value) => {
 const active = filters.authStates.includes(value);
 return (
 <button
 key={value}
 type="button"
 onClick={() => onFiltersChange({
 ...filters,
 authStates: active
 ? filters.authStates.filter((item) => item !== value)
 : [...filters.authStates, value],
 })}
 aria-pressed={active}
 className={cn(
  "px-3 py-2 text-[11px] font-medium transition-colors border text-left rounded-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
 active
  ? "bg-surface-highlight border-border-strong text-foreground"
  : "bg-surface-1 border-border text-muted-foreground hover:border-border-strong hover:text-foreground"
 )}
 >
 <span className="flex items-center justify-between gap-2">
 <span className="block">{authLabels[value]}</span>
 <span className={cn("inline-flex h-1.5 w-1.5 rounded-full", value === 'secure' ? 'bg-emerald-500' : value === 'mixed' ? 'bg-amber-500' : value === 'legacy' ? 'bg-rose-500' : 'bg-border', active ? 'opacity-100' : 'opacity-40')} />
 </span>
 </button>
 );
 })}
 </div>
 </section>

  <section className="space-y-3">
  <div className="flex items-center gap-2 text-muted-foreground">
  <AlertCircle size={12} />
  <span className="text-[10px] font-bold tracking-[0.08em]">Latency band</span>
 </div>
 <div className="grid grid-cols-2 gap-2">
 {(['low', 'moderate', 'high', 'critical', 'unknown'] as NasLatencyBucket[]).map((value) => {
 const active = filters.latencyBuckets.includes(value);
 return (
 <button
 key={value}
 type="button"
 onClick={() => onFiltersChange({
 ...filters,
 latencyBuckets: active
 ? filters.latencyBuckets.filter((item) => item !== value)
 : [...filters.latencyBuckets, value],
 })}
 aria-pressed={active}
 className={cn(
  "px-3 py-2 text-[11px] font-medium transition-colors border text-left rounded-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
 active
  ? "bg-surface-highlight border-border-strong text-foreground"
  : "bg-surface-1 border-border text-muted-foreground hover:border-border-strong hover:text-foreground"
 )}
 >
 <span className="flex items-center justify-between gap-2">
 <span className="block">{latencyLabels[value]}</span>
 <span className={cn("inline-flex h-1.5 w-1.5 rounded-full", value === 'low' ? 'bg-emerald-500' : value === 'moderate' ? 'bg-blue-500' : value === 'high' ? 'bg-amber-500' : value === 'critical' ? 'bg-rose-500' : 'bg-border', active ? 'opacity-100' : 'opacity-40')} />
 </span>
 </button>
 );
 })}
 </div>
 </section>

  <section className="space-y-3">
  <div className="flex items-center gap-2 text-muted-foreground">
  <ArrowUpRight size={12} />
  <span className="text-[10px] font-bold tracking-[0.08em]">Traffic load</span>
 </div>
 <div className="grid grid-cols-2 gap-2">
 {(['light', 'moderate', 'heavy', 'unknown'] as NasTrafficBucket[]).map((value) => {
 const active = filters.trafficBuckets.includes(value);
 return (
 <button
 key={value}
 type="button"
 onClick={() => onFiltersChange({
 ...filters,
 trafficBuckets: active
 ? filters.trafficBuckets.filter((item) => item !== value)
 : [...filters.trafficBuckets, value],
 })}
 aria-pressed={active}
 className={cn(
  "px-3 py-2 text-[11px] font-medium transition-colors border text-left rounded-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
 active
  ? "bg-surface-highlight border-border-strong text-foreground"
  : "bg-surface-1 border-border text-muted-foreground hover:border-border-strong hover:text-foreground"
 )}
 >
 <span className="flex items-center justify-between gap-2">
 <span className="block">{trafficLabels[value]}</span>
 <span className={cn("inline-flex h-1.5 w-1.5 rounded-full", value === 'light' ? 'bg-emerald-500' : value === 'moderate' ? 'bg-blue-500' : value === 'heavy' ? 'bg-rose-500' : 'bg-border', active ? 'opacity-100' : 'opacity-40')} />
 </span>
 </button>
 );
 })}
 </div>
 </section>

  <section className="space-y-3">
  <div className="flex items-center gap-2 text-muted-foreground">
  <RecentlyViewed size={12} />
  <span className="text-[10px] font-bold tracking-[0.08em]">Last seen</span>
 </div>
 <div className="grid grid-cols-2 gap-2">
 {(['fresh', 'recent', 'stale', 'expired', 'unknown'] as NasSeenBucket[]).map((value) => {
 const active = filters.lastSeenBuckets.includes(value);
 return (
 <button
 key={value}
 type="button"
 onClick={() => onFiltersChange({
 ...filters,
 lastSeenBuckets: active
 ? filters.lastSeenBuckets.filter((item) => item !== value)
 : [...filters.lastSeenBuckets, value],
 })}
 aria-pressed={active}
 className={cn(
  "px-3 py-2 text-[11px] font-medium transition-colors border text-left rounded-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
 active
  ? "bg-surface-highlight border-border-strong text-foreground"
  : "bg-surface-1 border-border text-muted-foreground hover:border-border-strong hover:text-foreground"
 )}
 >
 <span className="flex items-center justify-between gap-2">
 <span className="block">{seenLabels[value]}</span>
 <span className={cn("inline-flex h-1.5 w-1.5 rounded-full", value === 'fresh' ? 'bg-emerald-500' : value === 'recent' ? 'bg-blue-500' : value === 'stale' ? 'bg-amber-500' : value === 'expired' ? 'bg-rose-500' : 'bg-border', active ? 'opacity-100' : 'opacity-40')} />
 </span>
 </button>
 );
 })}
 </div>
 </section>

 <section className="space-y-3">
 <div className="flex items-center gap-2 text-muted-foreground">
 <MapPin size={12} />
  <span className="text-[10px] font-bold tracking-[0.08em]">Loaded rows: site facets</span>
  </div>
  <p className="text-[10px] leading-relaxed text-muted-foreground">Filters the current cursor window only. Use Server registry filters below to query a site across the registry.</p>
 <div className="space-y-1">
 {filteredSites.length === 0 ? (
 <p className="text-[11px] text-muted-foreground/60 italic px-3 py-2 border border-dashed border-border rounded-none">
 No sites currently have registered NAS
 </p>
 ) : (
 filteredSites.map((site) => {
 const active = filters.zones.includes(site.id.toString());
 return (
 <button
 key={site.id}
 type="button"
 onClick={() => toggleSite(site.id.toString())}
 aria-pressed={active}
 className={cn(
  "w-full flex items-center justify-between px-3 py-2 text-[11px] font-medium border transition-colors rounded-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
 active
  ? "bg-surface-highlight border-border-strong text-foreground font-semibold"
  : "bg-surface-0 border-border text-muted-foreground hover:bg-surface-1 hover:text-foreground"
 )}
 >
 <span className="truncate">{site.name}</span>
 <div className="flex items-center gap-2 shrink-0">
 <span className="text-[10px] font-mono tabular-nums text-muted-foreground">
 {facetCounts.siteCounts[site.id.toString()] ?? 0}
 </span>
  {active && <div className="w-1.5 h-1.5 bg-foreground rounded-full" />}
 </div>
 </button>
 );
 })
 )}
 </div>
 </section>

 {/* [2026-08-21] Registry group — enforced server-side via /nas/page params.
     REF: NAS-PAGE-SERVER-FILTERS-2026-08-21 */}
 <section className="space-y-3">
 <div className="flex items-center gap-2 text-muted-foreground">
 <Device size={12} />
  <span className="text-[10px] font-bold tracking-[0.08em]">Server registry filters</span>
 </div>

 <SessionFilterSelect label="Server site" value={filters.registry.siteId==null?'all':String(filters.registry.siteId)} onChange={value=>onFiltersChange({...filters,registry:{...filters.registry,siteId:value==='all'?null:Number(value)}})} options={[{value:'all',label:'Any site'},...sites.map(site=>({value:String(site.id),label:site.name}))]} />

 {([['enabled', 'RADIUS enabled'], ['monitored', 'Monitored']] as const).map(([key, label]) => (
 <div key={key} className="space-y-1">
 <span className="block text-[10px] font-bold tracking-wider text-muted-foreground">{label.toUpperCase()}</span>
 <div className="flex gap-1">
 {(['any', 'yes', 'no'] as const).map((value) => (
 <button
 key={value}
 type="button"
 onClick={() => onFiltersChange({ ...filters, registry: { ...filters.registry, [key]: value } })}
 aria-pressed={filters.registry[key] === value}
 className={cn(
  "flex-1 px-2 py-1.5 text-[10px] font-bold uppercase border transition-colors rounded-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
 filters.registry[key] === value
  ? "bg-surface-highlight border-border-strong text-foreground"
  : "bg-surface-0 border-border text-muted-foreground hover:text-foreground"
 )}
 >
 {value}
 </button>
 ))}
 </div>
 </div>
 ))}

 <div className="space-y-1">
 <span className="block text-[10px] font-bold tracking-wider text-muted-foreground">CAPABILITY</span>
 <div className="flex flex-wrap gap-1">
 {(['icmp', 'snmp', 'flow', 'dns', 'radius'] as const).map((cap) => (
 <button
 key={cap}
 type="button"
 onClick={() => onFiltersChange({ ...filters, registry: { ...filters.registry, capability: filters.registry.capability === cap ? null : cap } })}
 aria-pressed={filters.registry.capability === cap}
 className={cn(
  "px-2 py-1 text-[10px] font-bold uppercase border transition-colors rounded-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
 filters.registry.capability === cap
  ? "bg-surface-highlight border-border-strong text-foreground"
  : "bg-surface-0 border-border text-muted-foreground hover:text-foreground"
 )}
 >
 {cap}
 </button>
 ))}
 </div>
 </div>

 <div className="space-y-1">
 <span className="block text-[10px] font-bold tracking-wider text-muted-foreground">ROLE</span>
 <div className="flex flex-wrap gap-1">
 {(['core_nas', 'switch', 'access_point'] as const).map((role) => (
 <button
 key={role}
 type="button"
 onClick={() => onFiltersChange({ ...filters, registry: { ...filters.registry, deviceRole: filters.registry.deviceRole === role ? null : role } })}
 aria-pressed={filters.registry.deviceRole === role}
 className={cn(
  "px-2 py-1 text-[10px] font-bold uppercase border transition-colors rounded-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
 filters.registry.deviceRole === role
  ? "bg-surface-highlight border-border-strong text-foreground"
  : "bg-surface-0 border-border text-muted-foreground hover:text-foreground"
 )}
 >
 {role === 'core_nas' ? 'CORE' : role === 'access_point' ? 'AP' : 'SW'}
 </button>
 ))}
 </div>
 </div>
 </section>
 </div>

 </OperationalFilterDrawer>
 );
}
// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Label loaded-window site facets separately from server-enforced registry filters.
// REASON  : Two site controls appeared equivalent even though only one queries the complete registry.
// IMPACT  : NAS filter scope disclosure only; filter behavior is unchanged.
// REF     : NAS-ENTERPRISE-UX-AUDIT-2026-09-20
