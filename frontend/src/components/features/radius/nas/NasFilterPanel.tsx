// [2026-05-17] engineer@sistem.id
// CHANGE  : Swapped Tabler icons for IBM Carbon icons.
// REASON  : Satisfy user requirements for premium IBM Carbon aesthetics and avoid styling mismatch.
// IMPACT  : NAS operational filter panel aesthetics.
// REF     : none

// [2026-05-25] engineer@sistem.id
// CHANGE  : Refined NAS filter panel hierarchy, active-state chips, and action footer for NOC/Admin scanning.
// REASON  : Make filters faster to read and reduce the visual noise of the current technical panel.
// IMPACT  : NAS filter panel UX and operator filtering speed.
// REF     : NAS-ENTERPRISE-FILTER-PANEL-2026-05-25

// [2026-05-25] Codex
// CHANGE  : Rebalanced filter labels, option ordering, and empty states to read more like an operational control panel.
// REASON  : Make the filter drawer easier to scan and closer to the language NOC/admin users actually use.
// IMPACT  : NasFilterPanel layout, option copy, and filter summary.
// REF     : NAS-FILTER-PANEL-POLISH-2026-05-25

"use client";

import React, { useEffect, useMemo } from 'react';
import { cn } from '@/lib/utils';
import { 
    Close as X, 
    Filter, 
    BareMetalServer as Device, 
    Map as MapPin, 
    Timer,
    Reset,
    Warning as AlertCircle,
    ArrowUpRight,
    RecentlyViewed
} from '@carbon/icons-react';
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
    useEffect(() => {
        if (!isOpen) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onClose]);

    const activeSiteIds = useMemo(() => {
        return new Set(nasList.map((n) => n.site_id).filter(Boolean));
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
        });
    };

    const filteredSites = useMemo(() => {
        return sites
            .filter((s) => activeSiteIds.has(s.id))
            .slice()
            .sort((a, b) => a.name.localeCompare(b.name));
    }, [activeSiteIds, sites]);

    const activeFilterCount = useMemo(() => {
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
        <>
            <div className="fixed inset-0 z-[59] bg-black/40 backdrop-blur-[1px]" onClick={onClose} />
            <aside className="fixed right-0 top-[80px] z-[60] flex h-[calc(100vh-80px)] w-80 flex-col border-l border-zinc-800/80 bg-zinc-950 shadow-[0_12px_32px_rgba(0,0,0,0.45)]">
                <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-zinc-800/60">
                    <div className="min-w-0">
                        <div className="flex items-center gap-2 text-zinc-400">
                            <Filter size={15} />
                            <h3 className="text-[12px] font-semibold tracking-tight text-zinc-100">Filter NAS inventory</h3>
                        </div>
                        <p className="mt-1 text-[10px] text-zinc-500 leading-relaxed">
                            Narrow the registry by state, vendor, or deployment site.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-2 text-zinc-500 hover:text-zinc-100 hover:bg-zinc-900 border border-transparent hover:border-zinc-800 transition-colors rounded"
                        aria-label="Close filters"
                    >
                        <X size={16} />
                    </button>
                </div>

                <div className="px-5 py-3 border-b border-zinc-800/60 flex items-center justify-between gap-3 text-[10px] text-zinc-500">
                    <span className="font-medium tracking-tight">
                        {hasActiveFilters ? `${activeFilterCount} filter group${activeFilterCount === 1 ? '' : 's'} active` : 'No filters active'}
                    </span>
                    {hasActiveFilters && (
                        <button
                            type="button"
                            onClick={clearFilters}
                            className="inline-flex items-center gap-1 rounded px-2 py-1 text-zinc-400 transition-colors hover:bg-zinc-900 hover:text-zinc-100"
                        >
                            <Reset size={12} /> Clear all
                        </button>
                    )}
                </div>

                <div className="flex-1 overflow-y-auto custom-scrollbar px-5 py-4 space-y-6">
                    <section className="space-y-3">
                        <div className="flex items-center gap-2 text-zinc-500">
                            <Timer size={14} />
                            <span className="text-[10px] font-bold tracking-[0.08em] uppercase">Operational state</span>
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
                                            "px-3 py-2 text-[11px] font-medium transition-colors border text-left rounded active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60",
                                            active
                                                ? "bg-blue-500/10 border-blue-500/30 text-blue-400"
                                                : "bg-zinc-900 border-zinc-800 text-zinc-500 hover:border-zinc-700 hover:text-zinc-200"
                                        )}
                                    >
                                        <span className="block">{statusLabels[status]}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </section>

                    <section className="space-y-3">
                        <div className="flex items-center gap-2 text-zinc-500">
                            <Device size={12} />
                            <span className="text-[10px] font-bold tracking-[0.08em] uppercase">Hardware vendor</span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            {vendorOptions.length === 0 ? (
                                <span className="text-[10px] text-zinc-600 col-span-2">No vendor data</span>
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
                                                "px-3 py-2 text-[11px] font-medium transition-colors border text-left rounded active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60",
                                                active
                                                    ? "bg-blue-500/10 border-blue-500/30 text-blue-400"
                                                    : "bg-zinc-900 border-zinc-800 text-zinc-500 hover:border-zinc-700 hover:text-zinc-200"
                                            )}
                                        >
                                            <span className="block">{vendorLabel(vendor)}</span>
                                        </button>
                                    );
                                })
                            )}
                        </div>
                    </section>

                    <section className="space-y-3">
                        <div className="flex items-center gap-2 text-zinc-500">
                            <Timer size={14} />
                            <span className="text-[10px] font-bold tracking-[0.08em] uppercase">Telemetry health</span>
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
                                            "px-3 py-2 text-[11px] font-medium transition-colors border text-left rounded active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60",
                                            active
                                                ? "bg-blue-500/10 border-blue-500/30 text-blue-400"
                                                : "bg-zinc-900 border-zinc-800 text-zinc-500 hover:border-zinc-700 hover:text-zinc-200"
                                        )}
                                    >
                                        <span className="flex items-center justify-between gap-2">
                                            <span className="block">{healthLabels[value]}</span>
                                            <span className={cn("inline-flex h-1.5 w-1.5 rounded-full", value === 'healthy' ? 'bg-emerald-500' : value === 'warning' ? 'bg-amber-500' : value === 'critical' ? 'bg-rose-500' : value === 'offline' ? 'bg-zinc-500' : 'bg-zinc-700', active ? 'opacity-100' : 'opacity-40')} />
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </section>

                    <section className="space-y-3">
                        <div className="flex items-center gap-2 text-zinc-500">
                            <Timer size={14} />
                            <span className="text-[10px] font-bold tracking-[0.08em] uppercase">Poll freshness</span>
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
                                            "px-3 py-2 text-[11px] font-medium transition-colors border text-left rounded active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60",
                                            active
                                                ? "bg-blue-500/10 border-blue-500/30 text-blue-400"
                                                : "bg-zinc-900 border-zinc-800 text-zinc-500 hover:border-zinc-700 hover:text-zinc-200"
                                        )}
                                    >
                                        <span className="flex items-center justify-between gap-2">
                                            <span className="block">{pollingLabels[value]}</span>
                                            <span className={cn("inline-flex h-1.5 w-1.5 rounded-full", value === 'fresh' ? 'bg-emerald-500' : value === 'recent' ? 'bg-blue-500' : value === 'stale' ? 'bg-amber-500' : value === 'expired' ? 'bg-rose-500' : 'bg-zinc-700', active ? 'opacity-100' : 'opacity-40')} />
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </section>

                    <section className="space-y-3">
                        <div className="flex items-center gap-2 text-zinc-500">
                            <Device size={12} />
                            <span className="text-[10px] font-bold tracking-[0.08em] uppercase">Security posture</span>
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
                                            "px-3 py-2 text-[11px] font-medium transition-colors border text-left rounded active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60",
                                            active
                                                ? "bg-blue-500/10 border-blue-500/30 text-blue-400"
                                                : "bg-zinc-900 border-zinc-800 text-zinc-500 hover:border-zinc-700 hover:text-zinc-200"
                                        )}
                                    >
                                        <span className="flex items-center justify-between gap-2">
                                            <span className="block">{authLabels[value]}</span>
                                            <span className={cn("inline-flex h-1.5 w-1.5 rounded-full", value === 'secure' ? 'bg-emerald-500' : value === 'mixed' ? 'bg-amber-500' : value === 'legacy' ? 'bg-rose-500' : 'bg-zinc-700', active ? 'opacity-100' : 'opacity-40')} />
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </section>

                    <section className="space-y-3">
                        <div className="flex items-center gap-2 text-zinc-500">
                            <AlertCircle size={12} />
                            <span className="text-[10px] font-bold tracking-[0.08em] uppercase">Latency band</span>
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
                                            "px-3 py-2 text-[11px] font-medium transition-colors border text-left rounded active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60",
                                            active
                                                ? "bg-blue-500/10 border-blue-500/30 text-blue-400"
                                                : "bg-zinc-900 border-zinc-800 text-zinc-500 hover:border-zinc-700 hover:text-zinc-200"
                                        )}
                                    >
                                        <span className="flex items-center justify-between gap-2">
                                            <span className="block">{latencyLabels[value]}</span>
                                            <span className={cn("inline-flex h-1.5 w-1.5 rounded-full", value === 'low' ? 'bg-emerald-500' : value === 'moderate' ? 'bg-blue-500' : value === 'high' ? 'bg-amber-500' : value === 'critical' ? 'bg-rose-500' : 'bg-zinc-700', active ? 'opacity-100' : 'opacity-40')} />
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </section>

                    <section className="space-y-3">
                        <div className="flex items-center gap-2 text-zinc-500">
                            <ArrowUpRight size={12} />
                            <span className="text-[10px] font-bold tracking-[0.08em] uppercase">Traffic load</span>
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
                                            "px-3 py-2 text-[11px] font-medium transition-colors border text-left rounded active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60",
                                            active
                                                ? "bg-blue-500/10 border-blue-500/30 text-blue-400"
                                                : "bg-zinc-900 border-zinc-800 text-zinc-500 hover:border-zinc-700 hover:text-zinc-200"
                                        )}
                                    >
                                        <span className="flex items-center justify-between gap-2">
                                            <span className="block">{trafficLabels[value]}</span>
                                            <span className={cn("inline-flex h-1.5 w-1.5 rounded-full", value === 'light' ? 'bg-emerald-500' : value === 'moderate' ? 'bg-blue-500' : value === 'heavy' ? 'bg-rose-500' : 'bg-zinc-700', active ? 'opacity-100' : 'opacity-40')} />
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </section>

                    <section className="space-y-3">
                        <div className="flex items-center gap-2 text-zinc-500">
                            <RecentlyViewed size={12} />
                            <span className="text-[10px] font-bold tracking-[0.08em] uppercase">Last seen</span>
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
                                            "px-3 py-2 text-[11px] font-medium transition-colors border text-left rounded active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60",
                                            active
                                                ? "bg-blue-500/10 border-blue-500/30 text-blue-400"
                                                : "bg-zinc-900 border-zinc-800 text-zinc-500 hover:border-zinc-700 hover:text-zinc-200"
                                        )}
                                    >
                                        <span className="flex items-center justify-between gap-2">
                                            <span className="block">{seenLabels[value]}</span>
                                            <span className={cn("inline-flex h-1.5 w-1.5 rounded-full", value === 'fresh' ? 'bg-emerald-500' : value === 'recent' ? 'bg-blue-500' : value === 'stale' ? 'bg-amber-500' : value === 'expired' ? 'bg-rose-500' : 'bg-zinc-700', active ? 'opacity-100' : 'opacity-40')} />
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </section>

                    <section className="space-y-3">
                        <div className="flex items-center gap-2 text-zinc-500">
                            <MapPin size={12} />
                            <span className="text-[10px] font-bold tracking-[0.08em] uppercase">Network site</span>
                        </div>
                        <div className="space-y-1">
                            {filteredSites.length === 0 ? (
                                <p className="text-[11px] text-zinc-600 italic px-3 py-2 border border-dashed border-zinc-800 rounded">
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
                                                "w-full flex items-center justify-between px-3 py-2 text-[11px] font-medium border transition-colors rounded active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60",
                                                active
                                                    ? "bg-blue-500/5 border-blue-500/20 text-blue-400"
                                                    : "bg-zinc-950 border-zinc-800 text-zinc-500 hover:bg-zinc-900 hover:text-zinc-200"
                                            )}
                                        >
                                            <span className="truncate">{site.name}</span>
                                            {active && <div className="w-1.5 h-1.5 bg-blue-500 rounded-full" />}
                                        </button>
                                    );
                                })
                            )}
                        </div>
                    </section>
                </div>

                <div className="flex items-center gap-3 border-t border-zinc-800/60 bg-zinc-900/20 p-5">
                    <button
                        type="button"
                        onClick={clearFilters}
                        className={cn(
                            "flex-1 py-2 text-[12px] font-semibold transition-colors rounded border",
                            hasActiveFilters
                                ? "text-zinc-300 border-zinc-800 bg-zinc-950 hover:text-zinc-100 hover:border-zinc-700"
                                : "text-zinc-600 border-zinc-900 bg-zinc-950/60 cursor-default"
                        )}
                        disabled={!hasActiveFilters}
                    >
                        Clear filters
                    </button>
                    <button
                        type="button"
                        onClick={onClose}
                        className="flex-1 py-2 bg-zinc-100 hover:bg-white text-zinc-950 text-[12px] font-semibold transition-colors active:scale-95 rounded"
                    >
                        Close panel
                    </button>
                </div>
            </aside>
        </>
    );
}
