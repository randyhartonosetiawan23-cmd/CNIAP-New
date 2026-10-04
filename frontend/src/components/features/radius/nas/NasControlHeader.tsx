// [DATE: 2026-09-23] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Standardize NasControlHeader with shared design tokens and clean enterprise action styling.
// REASON  : Eliminate hardcoded zinc colors to ensure full visual consistency across themes without AI-slop or bespoke overrides.
// IMPACT  : NAS header subtitle, sync status typography, and Add NAS CTA presentation only.
// REF     : NAS-UIX-POLISH-ENTERPRISE-2026-09-23

// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Strengthen NAS page hierarchy and use an off-white primary creation action.
// REASON  : The header was visually compressed and the generic primary color competed with status colors.
// IMPACT  : NAS header typography, wrapping, and action presentation only.
// REF     : NAS-UI-POLISH-2026-09-20

// [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Route NAS mutation and utility actions through the shared neutral button contract.
// REASON  : The header primary action bypassed the design system with a blue bespoke style.
// IMPACT  : NAS header action presentation only; permissions, handlers, and refresh behavior remain unchanged.
// REF     : UI-UX-NAS-BASELINE-2026-09-18

// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Adopt the shared operational page-header geometry for NAS inventory.
// REASON  : NAS used a divergent full-bleed toolbar despite matching the common route hierarchy.
// IMPACT  : NAS header presentation only; RBAC gates, actions, and telemetry remain unchanged.
// REF     : UI-CONSISTENCY-CONTRACT-2026-09-16

// [2026-08-18] Antigravity
// CHANGE : Polished enterprise control header typography, spacing, and utility action affordances.
// REASON : Maintain visual ergonomics and consistency with the modern NOC dashboard standard.
// IMPACT : NasControlHeader layout and status presentation.
// REF : NAS-HEADER-POLISH-2026-08-18

// [DATE: 2026-07-12] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Aligned the NAS header icon geometry with the NAS baseline radius scale.
// REASON  : The page header used a softer rounded-md icon block while the NAS baseline uses flat technical rounded controls.
// IMPACT  : NAS inventory header geometry only.
// REF     : NAS-UI-BASELINE-2026-07-12

// [2026-07-06] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Converted NAS page control header back to normal document flow and kept 56px enterprise control height.
// REASON  : Sticky sub-header overlaid the observability cards, hiding KPI titles and making the first row look clipped.
// IMPACT  : NAS Inventory page header stacking, spacing, and KPI card readability.
// REF     : NAS-HEADER-STACKING-FIX-2026-07-06

// [2026-05-17] engineer@sistem.id
// CHANGE : Swapped leading-none with leading-tight on page title to give descenders breathing room.
// REASON : Satisfy user request ("sesuaikan lagi gap nya") to prevent subtext from colliding with title descenders after font resize.
// IMPACT : NAS Control Header typography spacing.
// REF : HEADER-TYPOGRAPHY-GAP

// [2026-05-17] engineer@sistem.id
// CHANGE : Enlarged header container height slightly and increased title font size by 2px (to 15px).
// REASON : Satisfy user request ("perbanyak sedikit header dan font utama tambah 2 px jagnan") for balanced and readable page header.
// IMPACT : NAS Control Header visual structure.
// REF : HEADER-RESIZING

// [2026-05-17] engineer@sistem.id
// CHANGE : Standardized border radius of control buttons, dropdown, and search box from rounded-sm to rounded.
// REASON : Satisfy "coba ke 2" (attempt 2 / round 2) design request for 4px level 2 rounding.
// IMPACT : NAS Control Header layout, search input, actions, dropdowns.
// REF : BORDER-RADIUS-HARMONIZATION-2

// [2026-05-17] engineer@sistem.id
// CHANGE : Replaced BareMetalServer header icon with Network_2 to match the sidebar icon.
// REASON : Satisfies user request ("pertama liat lah iconsiten itu") to align sidebar and page header iconography.
// IMPACT : NAS header identity icon.
// REF : none

// [2026-05-18] engineer@sistem.id
// CHANGE : Removed search bar and filter button from header. Header is now identity + utility actions only.
// REASON : Search/filter belong contextually above the table (proximity principle), not in the page header.
// This keeps the header clean and follows Datadog/Grafana/UniFi NOC dashboard patterns.
// IMPACT : NasControlHeader props interface — removed query, onQueryChange, onFilterToggle, activeFilterCount.
// REF : NAS-SEARCH-CONTEXTUAL-PLACEMENT

// [2026-05-18] engineer@sistem.id
// CHANGE : Standardized import/export button icons in NasControlHeader to use official Carbon DocumentImport and DocumentExport.
// REASON : Satisfies user request for adjusted import/export icons, aligning with modern enterprise data registry guidelines.
// IMPACT : NAS Control Header layout, action buttons, and icons.
// REF : NAS-ICON-REFINEMENT

// [2026-05-25] engineer@sistem.id
// CHANGE : Refined NAS header copy, status language, and surface treatment for enterprise NOC/Admin use.
// REASON : Make the page purpose immediately recognizable while avoiding decorative glow-heavy chrome.
// IMPACT : NAS Control Header identity, status readability, and action button accessibility.
// REF : NAS-ENTERPRISE-WORKSPACE-2026-05-25

// [2026-05-25] Codex
// CHANGE : Tightened header spacing, state chips, and action affordances for faster NOC scanning on small and large screens.
// REASON : Keep the registry header readable as a single operational control bar instead of a decorative banner.
// IMPACT : NasControlHeader identity, sync status, and action controls.
// REF : NAS-HEADER-ENTERPRISE-POLISH-2026-05-25

// ============================================================
// CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-03] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Gate NAS import and creation controls by the authenticated write permission.
// REASON      : Read-only operators must not receive mutation affordances in the inventory header.
// RISK        : Client permission state may be stale; the backend remains the authoritative authorization boundary.
// MITIGATION  : Fail closed when permission data is absent and retain read-only refresh/export controls.
// TESTING     : NAS mutation-control visibility regression tests.
// APPROVAL    : Pending repository review.
// REF         : NAS-PROBE-RBAC-2026-09-03
// ============================================================

"use client";

import React from 'react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/Button';
import { 
 Add as Plus, 
 Renew as Refresh, 
 DocumentExport as Export,
 DocumentImport as Import,
 Network_2 as IconServer
} from '@/lib/icons/carbon';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/Select';

interface NasControlHeaderProps {
 onAddNas: () => void;
 onBatchImport: () => void;
 onRefresh: () => void;
 onExport: () => void;
 isApiHealthy: boolean;
 lastSyncTime: string;
 isRefreshing?: boolean;
 isExporting?: boolean;
 refreshCadence?: '30' | '45' | '60';
 onRefreshCadenceChange?: (c: '30' | '45' | '60') => void;
}

export function NasControlHeader({
 onAddNas,
 onBatchImport,
 onRefresh,
 onExport,
 isApiHealthy,
 lastSyncTime,
 isRefreshing = false,
 isExporting = false,
 refreshCadence = '30',
 onRefreshCadenceChange
}: NasControlHeaderProps) {
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('radius:write');

  return (
      <header data-ui-contract="page-header" className="relative z-10 flex min-h-[72px] flex-wrap items-center justify-between gap-3 border border-border bg-surface-1 px-4 py-3 md:px-5">
      {/* Left: Identity & Status */}
      <div className="flex items-center gap-3 min-w-0">
         <div className="h-9 w-9 bg-surface-1 border border-border flex items-center justify-center rounded-none shrink-0">
           <IconServer size={16} className="text-muted-foreground" />
        </div>
        <div className="flex flex-col justify-center min-w-0">
           <h1 className="truncate text-[18px] font-semibold leading-tight tracking-tight text-foreground">
            NAS Inventory
          </h1>
          <div className="hidden sm:flex items-center gap-2 mt-0.5">
            <span className="text-[10px] text-muted-foreground font-medium leading-none">
              RADIUS access nodes and telemetry registry
            </span>
            <span className="text-border text-[9px] leading-none">|</span>
            <div className="flex items-center gap-1.5 leading-none">
              <span className={cn(
                "w-1.5 h-1.5 rounded-full shrink-0",
                isApiHealthy ? "bg-emerald-500" : "bg-rose-500"
              )} />
              <span className="text-[10px] text-foreground-secondary font-medium leading-none">
                {isApiHealthy ? 'API active' : 'API offline'}
              </span>
            </div>
            <span className="text-border text-[9px] leading-none">|</span>
            <span className="text-[10px] text-muted-foreground font-mono tabular-nums leading-none">{lastSyncTime}</span>
          </div>
        </div>
      </div>

      {/* Right: Utility Actions */}
      <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto">
        <Button
          variant="outline"
          size="sm"
          onClick={onRefresh}
          className="h-9 w-9 px-0 text-[11px] sm:w-auto sm:px-4"
          title="Refresh NAS registry"
          aria-label="Refresh NAS registry"
        >
          <Refresh size={15} className={cn(isRefreshing && "animate-spin [animation-direction:reverse]")} />
          <span className="hidden md:inline">Refresh</span>
        </Button>

        <div className="hidden sm:block">
          <Select
            value={refreshCadence}
            onValueChange={(val) => onRefreshCadenceChange?.(val as '30' | '45' | '60')}
          >
            <SelectTrigger 
              className="h-9 w-auto min-w-[60px] border-border bg-surface-1 text-muted-foreground hover:border-border-strong hover:bg-surface-highlight hover:text-foreground text-[11px] font-medium px-2 rounded-none transition-colors cursor-pointer justify-between gap-1.5"
              title="UI refresh cadence"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-surface-1 border-border rounded-none min-w-[78px] w-[var(--radix-select-trigger-width)] shadow-panel-soft">
              <SelectItem value="30" className="text-[11px] font-bold [&>span:first-child]:hidden pl-2 pr-2">30s</SelectItem>
              <SelectItem value="45" className="text-[11px] font-bold [&>span:first-child]:hidden pl-2 pr-2">45s</SelectItem>
              <SelectItem value="60" className="text-[11px] font-bold [&>span:first-child]:hidden pl-2 pr-2">60s</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={onExport}
          isLoading={isExporting}
          className="h-9 w-9 px-0 text-[11px] sm:w-auto sm:px-4"
          title="Export registry"
          aria-label={isExporting ? 'Exporting registry' : 'Export registry'}
        >
          <Export size={15} />
          <span className="hidden md:inline">{isExporting ? 'Exporting...' : 'Export'}</span>
        </Button>

        {canWrite && (
          <Button
            variant="outline"
            size="sm"
            onClick={onBatchImport}
            className="h-9 w-9 px-0 text-[11px] sm:w-auto sm:px-4"
            title="Batch import NAS"
            aria-label="Batch import NAS"
          >
            <Import size={15} />
            <span className="hidden md:inline">Import</span>
          </Button>
        )}

        {canWrite && (
          <Button
            type="button"
            variant="default"
            size="sm"
            onClick={onAddNas}
            className="h-9 gap-2 whitespace-nowrap px-4 text-[11px]"
          >
            <Plus size={15} />
            <span>Add NAS</span>
          </Button>
        )}
      </div>
    </header>
  );
}
