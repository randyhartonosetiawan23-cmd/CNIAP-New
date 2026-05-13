// [2026-05-09] Antigravity
// CHANGE  : Created NasFilterPanel for high-density infrastructure filtering
// REASON  : Implement professional NOC filtering capabilities with Tabler icons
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
        <div className="fixed inset-0 z-[59]" onClick={onClose} aria-hidden="true" />
        <div className="fixed top-[80px] right-0 w-80 h-[calc(100vh-80px)] bg-[#0c0c0d] border-l border-zinc-800/60 shadow-xl z-[60] flex flex-col" role="dialog" aria-modal="true" aria-labelledby="filter-panel-title">
            <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800/40">
                <div className="flex items-center gap-2">
                    <Filter size={16} className="text-zinc-400" aria-hidden="true" />
                    <h3 id="filter-panel-title" className="text-[13px] font-semibold text-zinc-100 tracking-tight">Advanced Filters</h3>
                </div>
                <button onClick={onClose} className="p-1 hover:bg-zinc-800 text-zinc-500 transition-colors" aria-label="Close filter panel">
                    <X size={16} aria-hidden="true" />
                </button>
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-8">
                {/* Status Section */}
                <div className="space-y-3">
                    <div className="flex items-center gap-2 text-zinc-500">
                        <Activity size={12} aria-hidden="true" />
                        <span className="text-[11px] font-semibold tracking-tight">Operational State</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2" role="group" aria-label="Filter by operational state">
                        {(['operational', 'warning', 'critical', 'offline'] as NasInventoryStatus[]).map(status => (
                            <button
                                key={status}
                                onClick={() => toggleStatus(status)}
                                className={cn(
                                    "px-3 py-2 text-[11px] font-medium transition-all border text-left active:scale-[0.98]",
                                    filters.statuses.includes(status)
                                        ? "bg-blue-500/10 border-blue-500/30 text-blue-400"
                                        : "bg-zinc-900 border-zinc-800 text-zinc-500 hover:border-zinc-700"
                                )}
                                aria-pressed={filters.statuses.includes(status)}
                            >
                                {status.charAt(0).toUpperCase() + status.slice(1)}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Vendor Section */}
                <div className="space-y-3">
                    <div className="flex items-center gap-2 text-zinc-500">
                        <Device size={12} aria-hidden="true" />
                        <span className="text-[11px] font-semibold tracking-tight">Hardware Vendor</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2" role="group" aria-label="Filter by hardware vendor">
                        {['mikrotik', 'cisco', 'ubiquiti', 'generic'].map(vendor => (
                            <button
                                key={vendor}
                                onClick={() => toggleVendor(vendor)}
                                className={cn(
                                    "px-3 py-2 text-[11px] font-medium transition-all border text-left active:scale-[0.98]",
                                    filters.vendors.includes(vendor)
                                        ? "bg-blue-500/10 border-blue-500/30 text-blue-400"
                                        : "bg-zinc-900 border-zinc-800 text-zinc-500 hover:border-zinc-700"
                                )}
                                aria-pressed={filters.vendors.includes(vendor)}
                            >
                                {vendor.charAt(0).toUpperCase() + vendor.slice(1)}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Site Section */}
                <div className="space-y-3">
                    <div className="flex items-center gap-2 text-zinc-500">
                        <MapPin size={12} aria-hidden="true" />
                        <span className="text-[11px] font-semibold tracking-tight">Network Site</span>
                    </div>
                    <div className="space-y-1" role="group" aria-label="Filter by network site">
                        {filteredSites.length === 0 ? (
                            <p className="text-[11px] text-zinc-600 italic px-3 py-2" role="status">No sites with registered NAS</p>
                        ) : (
                            filteredSites.map(site => (
                                <button
                                    key={site.id}
                                    onClick={() => toggleSite(site.id.toString())}
                                    className={cn(
                                        "w-full flex items-center justify-between px-3 py-2 text-[11px] font-medium border transition-all active:scale-[0.98]",
                                        filters.zones.includes(site.id.toString())
                                            ? "bg-blue-500/5 border-blue-500/20 text-blue-400"
                                            : "bg-transparent border-transparent text-zinc-500 hover:bg-zinc-900"
                                    )}
                                    aria-pressed={filters.zones.includes(site.id.toString())}
                                >
                                    {site.name}
                                    {filters.zones.includes(site.id.toString()) && <div className="w-1.5 h-1.5 bg-blue-500 rounded-full" aria-hidden="true" />}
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
                    className="flex-1 py-2 bg-zinc-100 hover:bg-white text-zinc-950 text-[12px] font-semibold transition-all active:scale-95"
                    aria-label="Close filter panel"
                >
                    Close
                </button>
            </div>
        </div>
        </>
    );
}
