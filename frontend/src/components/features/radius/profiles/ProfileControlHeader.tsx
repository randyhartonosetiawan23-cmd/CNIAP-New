// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Complete the profile tab accessibility contract with linked panels and keyboard navigation.
// REASON  : The tablist exposed selection state but did not identify its panels or support arrow-key navigation.
// IMPACT  : Profile header keyboard and screen-reader behavior only; tab data and mutation handlers are unchanged.
// REF     : UI-CONSISTENCY-AUDIT-2026-09-20

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Replace broad transition-all utilities with explicit interaction transitions.
// REASON  : Broad transitions animated unrelated layout properties and made dense enterprise screens feel imprecise.
// IMPACT  : Frontend transition styling only; state, layout logic, handlers, and data flows remain unchanged.
// REF     : UI-INTERACTION-CONSISTENCY-2026-09-17

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Remove physical hover and press transforms from enterprise interactions.
// REASON  : Scale and rotate utilities caused layout jitter and inconsistent control affordances.
// IMPACT  : Frontend interaction presentation only; handlers, state, and data flows remain unchanged.
// REF     : UI-INTERACTION-STABILITY-2026-09-17

// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Adopt the shared operational page-header geometry for profile management.
// REASON  : Profile controls used an incompatible header surface and height.
// IMPACT  : Profile header presentation only; tabs, filters, and actions are unchanged.
// REF     : UI-CONSISTENCY-CONTRACT-2026-09-16

// [2026-05-18] engineer@sistem.id
// CHANGE : Integrated syncCadence dropdown select and updated comment block to reflect full telemetry sync parity with NAS/Users
// REASON : User request: exact header layout parity with NAS/Users, including real-time telemetry auto-sync dropdown control
// IMPACT : RADIUS Profiles/QoS operational interface header controls and sync cadence
// REF : NOC-OPERATIONAL-REDSIGN, WINBOX-UX-REDESIGN

// [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Normalize the profile header surface, wrapping, and focus affordances.
// REASON  : The combined profile/QoS controls overflowed narrow viewports and used a noncanonical zinc header surface.
// IMPACT  : Profile header presentation and keyboard affordances only; tabs, filters, and actions remain unchanged.
// REF     : RADIUS-PROFILES-QOS-UI-CONSISTENCY-2026-09-19

"use client";

import React from 'react';
import { cn } from '@/lib/utils';
import { 
 Add as Plus, 
 Renew as Refresh, 
 Filter, 
 Search,
 Layers as LayersIcon
} from '@/lib/icons/carbon';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/Select';

interface ProfileControlHeaderProps {
 activeTab: 'groups' | 'qos';
 onTabChange: (tab: 'groups' | 'qos') => void;
 query: string;
 onQueryChange: (q: string) => void;
 onAdd: () => void;
 onRefresh: () => void;
 onFilterToggle: () => void;
 isApiHealthy: boolean;
 lastSyncTime: string;
 isRefreshing?: boolean;
 activeFilterCount?: number;
 refreshCadence?: '30' | '45' | '60';
 onRefreshCadenceChange?: (c: '30' | '45' | '60') => void;
}

const profileTabOrder = ['groups', 'qos'] as const;
const profileTabIds = {
 groups: 'profile-tab-groups',
 qos: 'profile-tab-qos',
} as const;
const profilePanelIds = {
 groups: 'profile-panel-groups',
 qos: 'profile-panel-qos',
} as const;

export function ProfileControlHeader({
 activeTab,
 onTabChange,
 query,
 onQueryChange,
 onAdd,
 onRefresh,
 onFilterToggle,
 isApiHealthy,
 lastSyncTime,
 isRefreshing = false,
 activeFilterCount = 0,
 refreshCadence = '30',
 onRefreshCadenceChange
}: ProfileControlHeaderProps) {
 const handleTabKeyDown = (
  event: React.KeyboardEvent<HTMLButtonElement>,
  currentTab: ProfileControlHeaderProps['activeTab'],
 ) => {
  const currentIndex = profileTabOrder.indexOf(currentTab);
  let nextIndex = currentIndex;

  if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
   nextIndex = (currentIndex + 1) % profileTabOrder.length;
  } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
   nextIndex = (currentIndex - 1 + profileTabOrder.length) % profileTabOrder.length;
  } else if (event.key === 'Home') {
   nextIndex = 0;
  } else if (event.key === 'End') {
   nextIndex = profileTabOrder.length - 1;
  } else {
   return;
  }

  event.preventDefault();
  const nextTab = profileTabOrder[nextIndex];
  onTabChange(nextTab);
  document.getElementById(profileTabIds[nextTab])?.focus();
 };

 return (
  <header data-ui-contract="page-header" className="relative z-10 flex min-h-[72px] flex-wrap items-center justify-between gap-2 border border-border bg-surface-1 px-3 py-3 sm:flex-nowrap sm:gap-4 sm:px-4 md:px-5">
  {/* Left: Identity & Tab Switcher */}
  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3 sm:gap-5">
  <div className="flex min-w-0 items-center gap-3">
  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-none border border-border bg-surface-1 shadow-none">
  <LayersIcon size={18} className="text-muted-foreground" />
  </div>
  <div className="flex min-w-0 flex-col justify-center">
  <h1 className="truncate text-[14px] font-bold leading-tight tracking-tight text-foreground sm:text-[15px]">
  Profile & QoS
  </h1>
  <div className="hidden items-center gap-2 mt-1 sm:flex">
  <div className="flex items-center gap-1.5">
 <div className={cn(
 "w-1 h-1 rounded-full transition-colors duration-500",
 isApiHealthy 
 ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)] animate-heartbeat" 
 : "bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.5)]"
 )}/>
 <span className="text-[9px] text-zinc-400 font-semibold tracking-tight">
 {isApiHealthy ? 'Authoritative' : 'Degraded'}
 </span>
 </div>
  <span className="text-muted-foreground font-bold text-[8px]">•</span>
  <div className="flex items-center gap-1">
  <span className="text-[8px] font-bold tracking-tighter text-muted-foreground opacity-80">Sync</span>
  <span className="text-[9px] font-mono font-bold tracking-tight text-foreground">{lastSyncTime}</span>
 </div>
 </div>
 </div>
 </div>

  <div role="tablist" aria-label="Profile management views" className="flex shrink-0 items-center rounded-none border border-border bg-surface-0 p-0.5">
   <button
   type="button"
   id={profileTabIds.groups}
   role="tab"
   aria-selected={activeTab === 'groups'}
   aria-controls={profilePanelIds.groups}
   tabIndex={activeTab === 'groups' ? 0 : -1}
   onClick={() => onTabChange('groups')}
   onKeyDown={(event) => handleTabKeyDown(event, 'groups')}
  className={cn(
  "min-h-9 px-2 text-[10px] font-bold transition-colors rounded-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:px-3",
  activeTab === 'groups'
  ? "bg-surface-highlight text-foreground shadow-sm"
  : "text-muted-foreground hover:bg-surface-highlight hover:text-foreground"
 )}
 >
 Service Policies
 </button>
   <button
   type="button"
   id={profileTabIds.qos}
   role="tab"
   aria-selected={activeTab === 'qos'}
   aria-controls={profilePanelIds.qos}
   tabIndex={activeTab === 'qos' ? 0 : -1}
   onClick={() => onTabChange('qos')}
   onKeyDown={(event) => handleTabKeyDown(event, 'qos')}
  className={cn(
  "min-h-9 px-2 text-[10px] font-bold transition-colors rounded-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:px-3",
  activeTab === 'qos'
  ? "bg-surface-highlight text-foreground shadow-sm"
  : "text-muted-foreground hover:bg-surface-highlight hover:text-foreground"
 )}
 >
 QoS Templates
 </button>
 </div>
 </div>

 {/* Right: Search & Actions */}
  <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5 sm:flex-none sm:gap-2">
  <div className="relative min-w-0 flex-1 items-center group sm:flex-none">
  <Search size={14} className="absolute left-2.5 text-muted-foreground group-focus-within:text-foreground transition-colors" />
  <input
  aria-label="Search profiles and QoS templates"
  type="text"
  placeholder={activeTab === 'groups' ? "Search policies..." : "Search QoS templates..."}
  className="h-9 w-full rounded-none border border-border bg-surface-1 pl-7 pr-3 text-[11px] text-foreground placeholder:text-muted-foreground transition-colors focus:border-border-strong focus:bg-surface-highlight focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:w-40 md:w-48 lg:w-56"
 value={query}
 onChange={(e) => onQueryChange(e.target.value)}
 />
 </div>

  <div className="flex shrink-0 items-center gap-1.5">
  <button
  type="button"
  aria-label="Open profile filters"
  onClick={onFilterToggle}
  className="h-9 w-9 rounded-none border border-border px-0 text-muted-foreground transition-colors hover:bg-surface-highlight hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:w-auto sm:px-3"
  >
  <Filter size={16} />
 <span className="hidden sm:inline">Filter</span>
 {activeFilterCount > 0 && (
  <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full bg-success text-[8px] font-bold leading-none text-success-foreground">
 {activeFilterCount}
 </span>
 )}
 </button>

  <div className="mx-0.5 h-4 w-px bg-border" />

  <button
  type="button"
  aria-label="Refresh profile registry"
  onClick={onRefresh}
  className="h-9 w-9 rounded-none border border-border px-0 text-muted-foreground transition-colors hover:bg-surface-highlight hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:w-auto sm:px-2.5"
 title="Refresh Registry"
 >
  <Refresh size={16} className={cn(isRefreshing && "animate-spin")} />
 <span className="hidden sm:inline">Refresh</span>
 </button>

 <Select
 value={refreshCadence}
 onValueChange={(val) => onRefreshCadenceChange?.(val as '30' | '45' | '60')}
 >
  <SelectTrigger
  className="h-9 w-[78px] rounded-none border border-border bg-surface-1 px-2 text-[11px] font-medium text-foreground-secondary transition-colors hover:border-border-strong hover:bg-surface-highlight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background [&>svg]:hidden"
 title="Real-time Telemetry Refresh Cadence"
 >
 <SelectValue />
 </SelectTrigger>
  <SelectContent className="min-w-[78px] w-[var(--radix-select-trigger-width)] rounded-none border-border bg-surface-1 shadow-panel-soft">
 <SelectItem value="30" className="text-[10px] font-bold py-1.5 pl-2 pr-2 [&>span:first-child]:hidden rounded">30s Sync</SelectItem>
 <SelectItem value="45" className="text-[10px] font-bold py-1.5 pl-2 pr-2 [&>span:first-child]:hidden rounded">45s Sync</SelectItem>
 <SelectItem value="60" className="text-[10px] font-bold py-1.5 pl-2 pr-2 [&>span:first-child]:hidden rounded">60s Sync</SelectItem>
 </SelectContent>
 </Select>

  <button
  type="button"
  aria-label={activeTab === 'groups' ? 'Create profile' : 'Create QoS template'}
  onClick={onAdd}
  className="h-9 w-9 rounded-none bg-action-primary px-0 text-[11px] font-bold text-action-primary-foreground transition-colors hover:bg-action-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:w-auto sm:px-3"
  >
  <Plus size={16} />
  <span className="hidden sm:inline">{activeTab === 'groups' ? 'New Profile' : 'New Template'}</span>
 </button>
 </div>
 </div>
 </header>
 );
}
