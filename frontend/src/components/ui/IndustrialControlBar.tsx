// [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Normalize the shared registry filter action to the neutral enterprise scale.
// REASON  : The open-filter state still used the blue primary token while other controls used neutral surfaces.
// IMPACT  : Shared control-bar presentation only; filter, refresh, pagination, and reset behavior remain unchanged.
// REF     : UI-UX-NAS-BASELINE-2026-09-18

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Route Tabler icon imports through the application icon registry.
// REASON  : Keep the external icon package behind one frontend-owned boundary.
// IMPACT  : Frontend icon source boundary only; component behavior remains unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Normalize registry control surfaces, scale, and focus states.
// REASON  : Registry controls mixed h-10 controls, legacy colors, heavy depth, and physical scale effects.
// IMPACT  : Shared registry control bar presentation only; filter and pagination behavior remain unchanged.
// REF     : UI-CONSISTENCY-AUDIT-2026-09-17

// [2026-05-05] Antigravity
// CHANGE : Created IndustrialControlBar shared component
// REASON : Standardize the registry control patterns (Page/Refresh/Intelligence/Presets)
// IMPACT : NAS, Users, and all high-density registries
// REF : UI-UX-CONSOLIDATION

import React, { useState, useRef, useEffect } from "react";
import { cn } from "@/lib/utils";
import { Input } from "./Input";
import { 
 IconSearch, 
 IconRefresh, 
 IconAdjustmentsHorizontal, 
 IconChevronDown,
 IconX
} from "@/lib/icons";
import { motion, AnimatePresence } from "framer-motion";

interface IndustrialControlBarProps {
 query: string;
 onQueryChange: (q: string) => void;
 placeholder?: string;
 onRefresh: () => void;
 isRefreshing?: boolean;
 onReset: () => void;
 pageSize?: number;
 onPageSizeChange?: (s: number) => void;
 isAdvancedOpen?: boolean;
 onToggleAdvanced: () => void;
 activeFiltersCount?: number;
 metadataLeft?: React.ReactNode;
 metadataRight?: React.ReactNode;
 children?: React.ReactNode;
 hideSearch?: boolean;
}

export function IndustrialControlBar({
 query,
 onQueryChange,
 placeholder = "Search registry...",
 onRefresh,
 isRefreshing = false,
 onReset,
 pageSize = 10,
 onPageSizeChange,
 isAdvancedOpen = false,
 onToggleAdvanced,
 activeFiltersCount = 0,
 metadataLeft,
 metadataRight,
 children,
 hideSearch = false
}: IndustrialControlBarProps) {
 const [isPageSizeOpen, setIsPageSizeOpen] = useState(false);
 const dropdownRef = useRef<HTMLDivElement>(null);

 // Close dropdown on click outside
 useEffect(() => {
 function handleClickOutside(event: MouseEvent) {
 if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
 setIsPageSizeOpen(false);
 }
 }
 document.addEventListener("mousedown", handleClickOutside);
 return () => document.removeEventListener("mousedown", handleClickOutside);
 }, []);

 const pageSizes = [10, 25, 50, 100];

 return (
 <div data-testid="control-bar" data-ui-contract="control-bar" className="flex flex-col gap-3 border border-border bg-surface-0 p-3">
 {/* Top Row: Search & Action Matrix */}
 <div className="flex items-center gap-3">
 {!hideSearch && (
 <div className="relative flex-1 group">
 <IconSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-500 group-focus-within:text-zinc-100 transition-colors" />
 <Input
 value={query}
 onChange={(e) => onQueryChange(e.target.value)}
 placeholder={placeholder}
 className="pl-10 h-9 bg-surface-1 border-border focus:bg-surface-2 focus:border-border-strong transition-colors rounded-none text-xs font-medium placeholder:text-muted-foreground text-foreground shadow-none"
 />
 </div>
 )}

 {hideSearch && <div className="flex-1" />}

 {/* Action Matrix: all controls share h-10 and consistent type treatment */}
 <div className="flex items-stretch border border-border divide-x divide-border">
 {onPageSizeChange && (
 <div className="relative flex items-center bg-surface-1" ref={dropdownRef}>
 {/* Custom Dropdown Trigger */}
 <button
 onClick={() => setIsPageSizeOpen(!isPageSizeOpen)}
 className="h-9 px-4 flex items-center gap-3 hover:bg-surface-highlight transition-colors group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
 >
 <span className="text-xs font-medium tracking-tight text-muted-foreground whitespace-nowrap select-none">
 Rows
 </span>
 <span className="text-xs font-medium font-mono tabular-nums text-foreground min-w-[2ch]">
 {pageSize}
 </span>
 <IconChevronDown className={cn(
 "w-3.5 h-3.5 text-zinc-500 transition-transform duration-200",
 isPageSizeOpen ? "rotate-180 text-zinc-100" : "group-hover:text-zinc-300"
 )} />
 </button>

 {/* Custom Dropdown Panel */}
 <AnimatePresence>
 {isPageSizeOpen && (
 <motion.div
 initial={{ opacity: 0, y: 4 }}
 animate={{ opacity: 1, y: 0 }}
 exit={{ opacity: 0, y: 4 }}
 transition={{ duration: 0.15, ease: "easeOut" }}
 className="absolute top-full right-0 mt-1 w-24 bg-surface-1 border border-border shadow-panel-soft z-50 py-1"
 >
 {pageSizes.map((size) => (
 <button
 key={size}
 onClick={() => {
 onPageSizeChange(size);
 setIsPageSizeOpen(false);
 }}
 className={cn(
 "w-full px-4 py-2 text-left text-xs font-medium font-mono tabular-nums transition-colors flex items-center justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
 pageSize === size 
 ? "text-foreground bg-surface-highlight"
 : "text-muted-foreground hover:text-foreground hover:bg-surface-highlight"
 )}
 >
 {size}
 {pageSize === size && (
 <div className="w-1 h-1 bg-foreground" />
 )}
 </button>
 ))}
 </motion.div>
 )}
 </AnimatePresence>
 </div>
 )}

 <button
 onClick={onRefresh}
 disabled={isRefreshing}
 className="h-9 px-4 bg-surface-1 hover:bg-surface-highlight text-xs font-semibold tracking-tight text-muted-foreground hover:text-foreground transition-colors flex items-center gap-3 border border-border disabled:opacity-50 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
 >
  <IconRefresh className={cn("w-3.5 h-3.5 group-hover:text-foreground transition-colors", isRefreshing && "animate-spin")} strokeWidth={2.5} />
 Sync
 </button>

 <button
 onClick={onToggleAdvanced}
 className={cn(
 "h-9 px-4 transition-colors flex items-center gap-3 text-xs font-semibold tracking-tight border group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
 isAdvancedOpen
  ? "bg-action-primary text-action-primary-foreground border-border-strong"
 : "bg-surface-1 text-muted-foreground border-border hover:bg-surface-highlight hover:text-foreground"
 )}
 >
  <IconAdjustmentsHorizontal className={cn("w-3.5 h-3.5", isAdvancedOpen ? "text-action-primary-foreground" : "group-hover:text-foreground transition-colors")} strokeWidth={2.5} />
 Filters
 {activeFiltersCount > 0 && (
 <div className={cn(
 "ml-1 px-1.5 py-0.5 text-[10px] font-semibold leading-none",
 isAdvancedOpen ? "bg-white/20 text-white" : "bg-surface-highlight text-foreground"
 )}>
 {activeFiltersCount}
 </div>
 )}
 </button>

 {activeFiltersCount > 0 && (
 <button
 onClick={onReset}
 className="h-9 px-3 bg-destructive/10 hover:bg-destructive/20 text-destructive hover:text-destructive/80 transition-colors border border-destructive/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
 title="Reset all filters"
 >
 <IconX className="w-3.5 h-3.5" strokeWidth={2.5} />
 </button>
 )}
 </div>
 </div>

 {/* Bottom Row: Registry Metadata */}
 <div className="flex items-center justify-between px-2">
 <div className="text-xs font-medium text-muted-foreground">
 {metadataLeft || "Sync stream active"}
 </div>
 <div className="flex items-center gap-2 px-2.5 py-1 bg-emerald-500/5 border border-emerald-500/10">
 <div className="w-1.5 h-1.5 bg-emerald-500 animate-pulse" />
 <span className="text-[10px] font-bold text-emerald-500 tracking-tight">
 {metadataRight || "Registry synchronized"}
 </span>
 </div>
 </div>

 {/* Advanced Panel: Dynamic Filter Matrix */}
 <AnimatePresence>
 {isAdvancedOpen && children && (
 <motion.div
 initial={{ height: 0, opacity: 0 }}
 animate={{ height: "auto", opacity: 1 }}
 exit={{ height: 0, opacity: 0 }}
 className="overflow-hidden"
 >
 <div className="p-5 bg-surface-1 border border-border shadow-none relative">
 <div className="absolute inset-x-0 top-0 h-px bg-border pointer-events-none" />
 <div className="relative z-10">
 {children}
 </div>
 
 {/* Panel Close Trigger */}
 <button 
 onClick={onToggleAdvanced}
  className="absolute top-4 right-4 p-1 text-muted-foreground hover:text-foreground transition-colors z-20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
 >
 <IconX className="w-3.5 h-3.5" />
 </button>
 </div>
 </motion.div>
 )}
 </AnimatePresence>
 </div>
 );
}

/**
 * Standardized Industrial Filter Chip
 */
export function IndustrialFilterChip({ 
 label, 
 active, 
 onClick 
}: { 
 label: string; 
 active: boolean; 
 onClick: () => void 
}) {
 return (
 <button
 onClick={onClick}
 className={cn(
 "px-3 py-1 rounded-none text-xs font-medium tracking-tight transition-colors border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
 active 
 ? "bg-foreground border-foreground text-background"
 : "bg-surface-1 border-border text-muted-foreground hover:border-border-strong hover:text-foreground"
 )}
 >
 {label}
 </button>
 );
}

/**
 * Industrial Section Label for Filter Panels
 */
export function IndustrialFilterSection({ title, children }: { title: string; children: React.ReactNode }) {
 return (
 <div className="space-y-4">
 <h4 className="text-[10px] font-bold tracking-tight text-zinc-500 border-l border-zinc-800 pl-2">
 {title}
 </h4>
 <div className="flex flex-wrap gap-2">
 {children}
 </div>
 </div>
 );
}
