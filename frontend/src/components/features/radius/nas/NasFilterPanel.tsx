// [2026-05-15] Antigravity / engineer@sistem.id
// CHANGE  : Migrated NasFilterPanel from @tabler/icons-react → @carbon/icons-react
// REASON  : ADR-008 Total Carbon compliance
// IMPACT  : NAS filter panel icons
// REF     : ADR-008

"use client";

import React, { useEffect } from 'react';
import { cn } from '@/lib/utils';
import {
    Close,
    Filter,
    Product,
    Map,
    Task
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

    if (!isOpen) return null;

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

    const activeSiteIds = new Set(nasList.map(n => n.site_id).filter(Boolean));
    const filteredSites = sites.filter(s => activeSiteIds.has(s.id));

    return (
        <>
        <div className="fixed inset-0 z-[59] bg-black/40 backdrop-blur-[2px]" onClick={onClose} aria-hidden="true" />
        <div className="fixed top-[80px] right-0 w-80 h-[calc(100vh-80px)] bg-zinc-950/95 backdrop-blur-md border-l border-white/5 shadow-2xl z-[60] flex flex-col" role="dialog" aria-modal="true" aria-labelledby="filter-panel-title">
            <div className="flex items-center justify-between px-6 py-5 border-b border-white/5">
                <div className="flex items-center gap-2">
                    <Filter size={18} className="text-zinc-300" aria-hidden="true" />
                    <h3 id="filter-panel-title" className="text-[14px] font-bold text-white tracking-tight">Advanced Filters</h3>
                </div>
                <button onClick={onClose} className="p-1.5 hover:bg-zinc-800 text-zinc-400 transition-none" aria-label="Close filter panel">
                    <Close size={18} aria-hidden="true" />
                </button>
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-8">
                {/* Status Section */}
                <div className="space-y-4">
                    <div className="flex items-center gap-2 text-zinc-300 px-1 border-l-2 border-zinc-700">
                        <Task size={14} aria-hidden="true" />
                        <span className="text-[10px] font-bold tracking-[0.08em] uppercase">Operational State</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2" role="group" aria-label="Filter by operational state">
                        {(['operational', 'warning', 'critical', 'offline', 'maintenance', 'unmanaged'] as NasInventoryStatus[]).map(status => {
                            const isActive = filters.statuses.includes(status);
                            const stateColors: Record<NasInventoryStatus, string> = {
                                operational: isActive ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400 shadow-[0_0_10px_-2px_rgba(16,185,129,0.2)]" : "hover:border-emerald-500/30",
                                warning: isActive ? "bg-amber-500/10 border-amber-500/30 text-amber-400 shadow-[0_0_10px_-2px_rgba(245,158,11,0.2)]" : "hover:border-amber-500/30",
                                critical: isActive ? "bg-rose-500/10 border-rose-500/30 text-rose-400 shadow-[0_0_10px_-2px_rgba(244,63,94,0.2)]" : "hover:border-rose-500/30",
                                offline: isActive ? "bg-zinc-500/10 border-zinc-500/30 text-zinc-400 shadow-[0_0_10px_-2px_rgba(113,113,122,0.2)]" : "hover:border-zinc-500/30",
                                maintenance: isActive ? "bg-indigo-500/10 border-indigo-500/30 text-indigo-400 shadow-[0_0_10px_-2px_rgba(99,102,241,0.2)]" : "hover:border-indigo-500/30",
                                unmanaged: isActive ? "bg-slate-500/10 border-slate-500/30 text-slate-400 shadow-[0_0_10px_-2px_rgba(100,116,139,0.2)]" : "hover:border-slate-500/30"
                            };

                            return (
                                <button
                                    key={status}
                                    onClick={() => toggleStatus(status)}
                                    className={cn(
                                        "px-3 py-2 text-[11px] font-bold border text-left bg-zinc-900/50 border-zinc-800/60 text-zinc-400 transition-none",
                                        stateColors[status]
                                    )}
                                    aria-pressed={isActive}
                                >
                                    {status.charAt(0).toUpperCase() + status.slice(1)}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Vendor Section */}
                <div className="space-y-4">
                    <div className="flex items-center gap-2 text-zinc-300 px-1 border-l-2 border-zinc-700">
                        <Product size={14} aria-hidden="true" />
                        <span className="text-[10px] font-bold tracking-[0.08em] uppercase">Hardware Vendor</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2" role="group" aria-label="Filter by hardware vendor">
                        {['mikrotik', 'cisco', 'ubiquiti', 'generic'].map(vendor => (
                            <button
                                key={vendor}
                                onClick={() => toggleVendor(vendor)}
                                className={cn(
                                    "px-3 py-2 text-[11px] font-bold border text-left bg-zinc-900/50 border-zinc-800/60 text-zinc-400 transition-none",
                                    filters.vendors.includes(vendor)
                                        ? "bg-blue-500/10 border-blue-500/40 text-blue-400 shadow-[0_0_15px_-3px_rgba(59,130,246,0.1)]"
                                        : "hover:border-zinc-700 hover:text-zinc-300"
                                )}
                                aria-pressed={filters.vendors.includes(vendor)}
                            >
                                {vendor.charAt(0).toUpperCase() + vendor.slice(1)}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Site Section */}
                <div className="space-y-4">
                    <div className="flex items-center gap-2 text-zinc-300 px-1 border-l-2 border-zinc-700">
                        <Map size={14} aria-hidden="true" />
                        <span className="text-[10px] font-bold tracking-[0.08em] uppercase">Network Site</span>
                    </div>
                    <div className="space-y-1" role="group" aria-label="Filter by network site">
                        {filteredSites.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-10 px-4 border border-dashed border-zinc-800/60 rounded-sm bg-zinc-900/20">
                                <Map size={24} className="text-zinc-800 mb-2" />
                                <p className="text-[10px] text-zinc-500 font-bold uppercase tracking-widest text-center" role="status">No active sites found</p>
                            </div>
                        ) : (
                            filteredSites.map(site => (
                                <button
                                    key={site.id}
                                    onClick={() => toggleSite(site.id.toString())}
                                    className={cn(
                                        "w-full flex items-center justify-between px-3 py-3 text-[11px] font-bold border transition-none",
                                        filters.zones.includes(site.id.toString())
                                            ? "bg-blue-500/10 border-blue-500/30 text-blue-400 shadow-[0_0_10px_-2px_rgba(59,130,246,0.15)]"
                                            : "bg-transparent border-transparent text-zinc-400 hover:bg-zinc-900/60 hover:text-zinc-200"
                                    )}
                                    aria-pressed={filters.zones.includes(site.id.toString())}
                                >
                                    {site.name}
                                    {filters.zones.includes(site.id.toString()) && <div className="w-1.5 h-1.5 bg-blue-500 rounded-full shadow-[0_0_8px_rgba(59,130,246,0.5)]" aria-hidden="true" />}
                                </button>
                            ))
                        )}
                    </div>
                </div>
            </div>

            <div className="p-6 border-t border-zinc-800/40 bg-zinc-900/20 flex items-center gap-3">
                <button
                    onClick={clearFilters}
                    className="flex-1 py-2 text-[12px] font-medium text-zinc-500 hover:text-zinc-200 transition-colors"
                    aria-label="Reset all filters to default"
                >
                    Reset
                </button>
                <button
                    onClick={onClose}
                    className="flex-1 py-2 bg-zinc-100 hover:bg-white text-zinc-950 text-[12px] font-semibold"
                    aria-label="Close filter panel"
                >
                    Close
                </button>
            </div>
        </div>
        </>
    );
}
