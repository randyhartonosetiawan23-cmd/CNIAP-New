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
    Reset
} from '@carbon/icons-react';
import type { NasInventoryFilters, NasInventoryStatus } from '../nas-inventory.types';

interface NasFilterPanelProps {
    isOpen: boolean;
    onClose: () => void;
    filters: NasInventoryFilters;
    onFiltersChange: (filters: NasInventoryFilters) => void;
    sites: { id: number; name: string }[];
    nasList: { site_id: number | null }[];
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
            zones: []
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
        ].filter(Boolean).length;
    }, [filters.statuses.length, filters.vendors.length, filters.zones.length]);

    const hasActiveFilters = activeFilterCount > 0;
    const statusLabels: Record<NasInventoryStatus, string> = {
        operational: 'Operational',
        warning: 'Warning',
        critical: 'Critical',
        offline: 'Offline',
        maintenance: 'Maintenance',
        unmanaged: 'Unmanaged',
    };
    const vendorLabels: Record<string, string> = {
        mikrotik: 'MikroTik',
        cisco: 'Cisco',
        ubiquiti: 'Ubiquiti',
        generic: 'Generic',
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
                            {['mikrotik', 'cisco', 'ubiquiti', 'generic'].map((vendor) => {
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
                                        <span className="block">{vendorLabels[vendor]}</span>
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
