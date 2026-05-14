// [2026-05-14] Antigravity
// CHANGE  : Modernized NasFilterPanel with high-fidelity "Industrial Stealth" tokens
// REASON  : Implement infrastructure-grade filtering capabilities with consistent design language
// IMPACT  : NAS operational interface UX
// REF     : NOC-FILTER-SYSTEM

"use client";

import React, { useEffect } from 'react';
import { cn } from '@/lib/utils';
import { 
    IconX as X, 
    IconFilter as Filter, 
    IconDeviceDesktop as Device, 
    IconMapPin as MapPin, 
    IconActivity as Activity 
} from '@tabler/icons-react';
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
        <div className="fixed inset-0 z-[59] bg-black/20 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
        <div className="fixed top-[64px] right-0 w-85 h-[calc(100vh-64px)] bg-surface-1 border-l border-border-strong shadow-2xl z-[60] flex flex-col transition-all duration-300 animate-in slide-in-from-right" role="dialog" aria-modal="true" aria-labelledby="filter-panel-title">
            <div className="flex items-center justify-between px-8 py-6 border-b border-border-strong bg-surface-highlight/5">
                <div className="flex items-center gap-3">
                    <Filter size={18} className="text-primary" aria-hidden="true" />
                    <h3 id="filter-panel-title" className="text-[14px] font-black text-zinc-100 uppercase tracking-widest">Advanced_Filters</h3>
                </div>
                <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-sm hover:bg-surface-highlight text-zinc-500 hover:text-zinc-100 transition-all active:scale-90" aria-label="Close filter panel">
                    <X size={18} strokeWidth={2.5} aria-hidden="true" />
                </button>
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar p-8 space-y-10">
                {/* Status Section */}
                <div className="space-y-4">
                    <div className="flex items-center gap-3 text-zinc-500">
                        <Activity size={14} strokeWidth={2.5} aria-hidden="true" />
                        <span className="text-[11px] font-black uppercase tracking-widest">Operational_State</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5" role="group" aria-label="Filter by operational state">
                        {(['operational', 'warning', 'critical', 'offline'] as NasInventoryStatus[]).map(status => (
                            <button
                                key={status}
                                onClick={() => toggleStatus(status)}
                                className={cn(
                                    "px-4 py-3 text-[10px] font-black transition-all border text-left active:scale-[0.98] uppercase tracking-widest rounded-sm shadow-sm",
                                    filters.statuses.includes(status)
                                        ? "bg-primary/10 border-primary/30 text-primary shadow-[0_0_15px_rgba(0,111,255,0.1)]"
                                        : "bg-surface-0 border-border-strong text-zinc-500 hover:text-zinc-300 hover:border-zinc-700"
                                )}
                                aria-pressed={filters.statuses.includes(status)}
                            >
                                {status}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Vendor Section */}
                <div className="space-y-4">
                    <div className="flex items-center gap-3 text-zinc-500">
                        <Device size={14} strokeWidth={2.5} aria-hidden="true" />
                        <span className="text-[11px] font-black uppercase tracking-widest">Hardware_Vendor</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5" role="group" aria-label="Filter by hardware vendor">
                        {['mikrotik', 'cisco', 'ubiquiti', 'generic'].map(vendor => (
                            <button
                                key={vendor}
                                onClick={() => toggleVendor(vendor)}
                                className={cn(
                                    "px-4 py-3 text-[10px] font-black transition-all border text-left active:scale-[0.98] uppercase tracking-widest rounded-sm shadow-sm",
                                    filters.vendors.includes(vendor)
                                        ? "bg-primary/10 border-primary/30 text-primary shadow-[0_0_15px_rgba(0,111,255,0.1)]"
                                        : "bg-surface-0 border-border-strong text-zinc-500 hover:text-zinc-300 hover:border-zinc-700"
                                )}
                                aria-pressed={filters.vendors.includes(vendor)}
                            >
                                {vendor}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Site Section */}
                <div className="space-y-4">
                    <div className="flex items-center gap-3 text-zinc-500">
                        <MapPin size={14} strokeWidth={2.5} aria-hidden="true" />
                        <span className="text-[11px] font-black uppercase tracking-widest">Network_Registry_Site</span>
                    </div>
                    <div className="space-y-1.5" role="group" aria-label="Filter by network site">
                        {filteredSites.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-8 bg-surface-0 border border-border-strong border-dashed rounded-sm opacity-50">
                                <MapPin size={24} className="text-zinc-700 mb-2" strokeWidth={1.5} />
                                <p className="text-[10px] font-black text-zinc-600 uppercase tracking-widest" role="status">No_Active_Sites</p>
                            </div>
                        ) : (
                            filteredSites.map(site => (
                                <button
                                    key={site.id}
                                    onClick={() => toggleSite(site.id.toString())}
                                    className={cn(
                                        "w-full flex items-center justify-between px-4 py-3 text-[11px] font-black border transition-all active:scale-[0.98] rounded-sm uppercase tracking-widest",
                                        filters.zones.includes(site.id.toString())
                                            ? "bg-primary/10 border-primary/30 text-primary"
                                            : "bg-transparent border-transparent text-zinc-500 hover:bg-surface-highlight hover:text-zinc-300"
                                    )}
                                    aria-pressed={filters.zones.includes(site.id.toString())}
                                >
                                    {site.name}
                                    {filters.zones.includes(site.id.toString()) && (
                                        <div className="w-2 h-2 bg-primary rounded-full shadow-[0_0_8px_rgba(0,111,255,0.5)]" aria-hidden="true" />
                                    )}
                                </button>
                            ))
                        )}
                    </div>
                </div>
            </div>

            <div className="p-8 border-t border-border-strong bg-surface-highlight/5 flex items-center gap-4">
                <button
                    onClick={clearFilters}
                    className="flex-1 py-3 text-[11px] font-black text-zinc-500 hover:text-zinc-100 transition-all uppercase tracking-widest active:scale-95"
                    aria-label="Reset all filters to default"
                >
                    Reset_All
                </button>
                <button
                    onClick={onClose}
                    className="flex-1 py-3 bg-primary hover:bg-primary-hover text-white text-[11px] font-black transition-all active:scale-95 rounded-sm shadow-xl uppercase tracking-widest border border-primary/20"
                    aria-label="Close filter panel"
                >
                    Apply_Filters
                </button>
            </div>
        </div>
        </>
    );
}
