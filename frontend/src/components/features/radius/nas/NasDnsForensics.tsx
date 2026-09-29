// [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Normalize the DNS log search focus treatment to the neutral interaction ring.
// REASON  : Search input focus is an interaction state, not telemetry status, and should not consume the blue semantic color.
// IMPACT  : DNS log search presentation and keyboard focus only; query filtering remains unchanged.
// REF     : UI-UX-NAS-BASELINE-2026-09-18

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Replace broad transition-all utilities with explicit interaction transitions.
// REASON  : Broad transitions animated unrelated layout properties and made dense enterprise screens feel imprecise.
// IMPACT  : Frontend transition styling only; state, layout logic, handlers, and data flows remain unchanged.
// REF     : UI-INTERACTION-CONSISTENCY-2026-09-17

// [2026-07-30] Antigravity
// CHANGE  : Redesigned NasDnsForensics.tsx with high-contrast NOC panels, emerald active window pills, font-mono tables, and high-contrast text.
// REASON  : User requested full audit and enterprise NOC UI/UX polish on the DNS tab.
// IMPACT  : DNS Resolution tab visual contrast, font readability, domain expansion, and search usability.
// REF     : NAS-DNS-FORENSICS-POLISH-2026-07-30

// ============================================================
// CHANGE  : Surface DNS query failures separately from an empty telemetry result.
// REASON  : A failed DNS aggregation request must not be presented as proof that no DNS telemetry exists.
// IMPACT  : NAS detail DNS error state, retry action, and operator observability.
// REF     : NAS-DNS-TELEMETRY-UI-2026-09-02
// ============================================================

"use client";

import React, { useState, useMemo } from 'react';
import { cn } from '@/lib/utils';
import {
  Globe,
  Search,
  Time,
  Renew,
  ChevronDown,
  ChevronRight,
  Calendar,
  Filter,
} from '@/lib/icons/carbon';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/Tooltip';
import { useNasDnsForensics } from '@/hooks/useRadiusData';
import { formatTime } from '@/lib/formatters';

interface NasDnsForensicsProps {
  nasIp: string;
  isEnabled?: boolean;
}

// ─── Helper: extract root domain from FQDN ───────────────────────────────────
function getRootDomain(fqdn: string): string {
  const parts = fqdn.split('.');
  if (parts.length <= 2) return fqdn;
  return parts.slice(-2).join('.');
}

const EMPTY_SUBDOMAINS: Record<string, { fqdn: string; count: number; last: string }[]> = {};

export function NasDnsForensics({ nasIp, isEnabled = true }: NasDnsForensicsProps) {
  const [granularity, setGranularity] = useState<'1h' | '1d' | '1w' | '1m' | '1y'>('1d');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedDomain, setExpandedDomain] = useState<string | null>(null);
  const [logSearch, setLogSearch] = useState('');

  const { data: forensics, isError, isLoading, isRefetching, refetch } = useNasDnsForensics(nasIp, granularity, isEnabled);

  // ─── Subdomain drill-down: group recent_logs by root domain ──────────────
  const subdomainMap = useMemo(() => {
    if (!forensics?.recent_logs || forensics.recent_logs.length === 0) return EMPTY_SUBDOMAINS;

    const map: Record<string, Record<string, { count: number; last: string }>> = {};
    for (const log of forensics.recent_logs) {
      const root = getRootDomain(log.domain);
      if (!map[root]) map[root] = {};
      if (!map[root][log.domain]) map[root][log.domain] = { count: 0, last: log.timestamp };
      map[root][log.domain].count++;
      if (log.timestamp > map[root][log.domain].last) map[root][log.domain].last = log.timestamp;
    }
    const result: Record<string, { fqdn: string; count: number; last: string }[]> = {};
    for (const root of Object.keys(map)) {
      result[root] = Object.entries(map[root])
        .map(([fqdn, v]) => ({ fqdn, ...v }))
        .sort((a, b) => b.count - a.count);
    }
    return result;
  }, [forensics]);

  // ─── Filtered top_domains by search ──────────────────────────────────────
  const filteredDomains = useMemo(() => {
    if (!forensics) return [];
    const domainMap = new Map<string, number>();

    if (forensics.top_domains) {
      forensics.top_domains.forEach(d => {
        domainMap.set(d.domain, d.hits);
      });
    }

    if (forensics.recent_logs) {
      forensics.recent_logs.forEach(log => {
        const root = getRootDomain(log.domain);
        if (!domainMap.has(root)) {
          domainMap.set(root, 0);
        }
      });
    }

    const allDomains = Array.from(domainMap.entries()).map(([domain, hits]) => ({ domain, hits }));

    const q = searchQuery.toLowerCase().trim();
    if (!q) {
      return forensics.top_domains || [];
    }

    const filtered = allDomains.filter(d => {
      if (d.domain.toLowerCase().includes(q)) return true;
      const subdomains = subdomainMap[d.domain];
      if (subdomains && subdomains.some(s => s.fqdn.toLowerCase().includes(q))) return true;
      return false;
    });

    return filtered.sort((a, b) => b.hits - a.hits);
  }, [forensics, searchQuery, subdomainMap]);

  // ─── Filtered recent_logs by search ──────────────────────────────────────
  const filteredLogs = useMemo(() => {
    if (!forensics?.recent_logs) return [];
    const q = logSearch.toLowerCase().trim();
    if (!q) return forensics.recent_logs;
    return forensics.recent_logs.filter(log =>
      log.domain.toLowerCase().includes(q) ||
      log.client_ip.toLowerCase().includes(q) ||
      (log.query_type && log.query_type.toLowerCase().includes(q))
    );
  }, [forensics, logSearch]);

  const maxHits = useMemo(() => filteredDomains.length > 0 ? Math.max(...filteredDomains.map(d => d.hits), 1) : 1, [filteredDomains]);
  const isMonthly = useMemo(() => granularity === '1m' || granularity === '1y', [granularity]);

  // ─── Disabled State ───────────────────────────────────────────────────────
  if (!isEnabled) {
    return (
      <div className="flex min-h-[180px] flex-1 flex-col items-center justify-center gap-3 border border-border bg-surface-1 p-8 select-none">
        <div className="flex h-12 w-12 items-center justify-center rounded-full border border-border bg-surface-1">
          <Globe size={24} className="text-muted-foreground" />
        </div>
        <div className="text-center space-y-1 max-w-sm">
          <p className="text-[12px] font-semibold text-foreground">DNS Resolution Tracker is Disabled</p>
          <p className="text-[10.5px] font-medium leading-relaxed text-muted-foreground">
            L7 domain resolution and query forensics tracking is currently disabled for this NAS node. To capture and audit domain queries, toggle on DNS Tracker in the NAS registration configuration.
          </p>
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div
        role="alert"
        className="flex min-h-[180px] flex-1 flex-col items-center justify-center gap-3 border border-rose-500/30 bg-surface-1 p-8"
      >
        <div className="w-12 h-12 rounded-full bg-rose-500/10 border border-rose-500/30 flex items-center justify-center">
          <Globe size={24} className="text-rose-400" aria-hidden="true" />
        </div>
        <div className="text-center space-y-1 max-w-sm">
          <p className="text-[12px] font-semibold text-foreground">DNS telemetry unavailable</p>
          <p className="text-[10.5px] font-medium leading-relaxed text-muted-foreground">
            The DNS forensics service did not return telemetry for this request. Existing results are not being replaced with an empty state.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refetch()}
          disabled={isRefetching}
          className="flex items-center gap-1.5 rounded-none border border-rose-500/30 bg-rose-500/10 px-4 py-1.5 text-[10px] font-semibold text-foreground transition-colors hover:bg-rose-500/20 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <Renew size={12} className={cn(isRefetching && "animate-spin")} aria-hidden="true" />
          <span>{isRefetching ? 'Retrying...' : 'Retry DNS telemetry'}</span>
        </button>
      </div>
    );
  }

  // ─── Loading State ────────────────────────────────────────────────────────
  if (isLoading) {
    return (
      <div className="flex flex-col gap-4 flex-1 p-2">
        <div className="h-9 animate-pulse rounded-none bg-surface-1" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 flex-1">
          <div className="flex h-[360px] flex-col gap-3 rounded-none border border-border bg-surface-1 p-4 animate-pulse">
            <div className="h-4 w-32 rounded-none bg-surface-2" />
            <div className="h-8 rounded-none bg-surface-2" />
            <div className="space-y-2 flex-1">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-7 rounded-none bg-surface-2/60" />
              ))}
            </div>
          </div>
          <div className="flex h-[360px] flex-col gap-3 rounded-none border border-border bg-surface-1 p-4 animate-pulse">
            <div className="h-4 w-32 rounded-none bg-surface-2" />
            <div className="h-8 rounded-none bg-surface-2" />
            <div className="space-y-2 flex-1">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-7 rounded-none bg-surface-2/60" />
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isEmpty = !forensics ||
    (forensics.top_domains.length === 0 && forensics.recent_logs.length === 0);

  return (
    <div className="space-y-4 flex flex-col flex-1 overflow-hidden select-none">
      {/* ── Header ── */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border pb-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
          <Globe size={15} className="text-emerald-400" />
          <span className="truncate text-[12px] font-bold tracking-tight text-foreground">DNS Resolution Forensics</span>
          <span className="text-[9px] font-bold font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 rounded tracking-wider uppercase">
            L7 Network Audit
          </span>
        </div>

          <div className="flex max-w-full items-center gap-2 overflow-x-auto">
          {/* Horizon Selector */}
          <div className="flex shrink-0 items-center gap-0.5 rounded-none border border-border bg-surface-1 p-0.5">
            <span className="px-1.5 text-[10px] font-medium text-muted-foreground">Window:</span>
            {(['1h', '1d', '1w', '1m', '1y'] as const).map((t) => (
              <button
                  key={t}
                  type="button"
                  onClick={() => { setGranularity(t); setExpandedDomain(null); }}
                  aria-pressed={granularity === t}
                className={cn(
                  "rounded-none border border-transparent px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider transition-colors",
                  granularity === t
                    ? "border-border-strong bg-surface-highlight text-foreground"
                    : "text-muted-foreground hover:bg-surface-highlight hover:text-foreground"
                )}
              >
                {t === '1h' ? '1h' : t === '1d' ? '24h' : t === '1w' ? '7d' : t === '1m' ? '30d' : '1y'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => refetch()}
            aria-label="Refresh DNS forensics"
            disabled={isRefetching}
            className={cn("group rounded-none border border-border p-1.5 transition-colors hover:bg-surface-highlight", isRefetching && "opacity-50")}
            title="Refresh DNS telemetry"
          >
            <Renew size={13} className={cn("text-muted-foreground transition-colors group-hover:text-foreground", isRefetching && "animate-spin")} />
          </button>
        </div>
      </div>

      {isEmpty ? (
        <div className="flex min-h-[180px] flex-1 flex-col items-center justify-center gap-3 border border-border bg-surface-1 p-8">
          <div className="flex h-12 w-12 items-center justify-center rounded-full border border-border bg-surface-1">
            <Globe size={24} className="text-muted-foreground" />
          </div>
          <div className="text-center space-y-1 max-w-sm">
            <p className="text-[12px] font-semibold text-foreground">No DNS Telemetry Intercepted</p>
            <p className="text-[10.5px] font-medium leading-relaxed text-muted-foreground">
              No DNS resolution logs found for this NAS within the selected window. Verify DNS probe settings or select a wider window.
            </p>
          </div>
          <button
            type="button"
            onClick={() => refetch()}
            className="mt-1 flex items-center gap-1.5 rounded-none border border-border-strong bg-action-primary px-4 py-1.5 text-[10px] font-bold text-action-primary-foreground transition-colors hover:bg-action-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            <Renew size={12} className={cn(isRefetching && "animate-spin")} />
            <span>Refresh Registry</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 flex-1 overflow-hidden min-h-0">

          {/* ── LEFT PANEL: Domain Ranking + Search + Drill-down ── */}
          <section className="flex flex-col gap-3 overflow-hidden border border-border bg-surface-1 p-3.5">
             <div className="flex items-center justify-between border-b border-border pb-2">
              <div className="flex items-center gap-2">
                {isMonthly
                  ? <Calendar size={14} className="text-emerald-400" />
                  : <Filter size={14} className="text-emerald-400" />
                }
                <h4 className="text-[11.5px] font-semibold tracking-tight text-foreground">
                  {isMonthly ? 'Monthly Top FQDNs' : 'Domain Resolution Hierarchy'}
                </h4>
                <span className="text-[9.5px] font-bold font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 px-1.5 py-0.5 rounded">
                  {filteredDomains.length} domains
                </span>
              </div>
              <TooltipProvider delayDuration={100}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="cursor-help border-b border-dotted border-border-strong text-[10px] font-medium text-muted-foreground">
                      Root Domain Aggregation
                    </span>
                  </TooltipTrigger>
                   <TooltipContent side="top" className="z-50 max-w-[240px] border border-border-strong bg-surface-1 p-2 text-[10px] leading-relaxed text-foreground shadow-panel-soft">
                    Root domain counts aggregate all subdomains. Click any domain row to expand full FQDN breakdown.
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search size={13} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => { setSearchQuery(e.target.value); setExpandedDomain(null); }}
              aria-label="Filter DNS domains"
              placeholder="Filter root domain or subdomains..."
              className="w-full rounded-none border border-border bg-surface-0 py-1.5 pl-8 pr-3 text-[11px] font-mono text-foreground placeholder:text-muted-foreground focus:border-border-strong focus:outline-none focus:ring-1 focus:ring-ring transition-colors"
              />
            </div>

            {/* Domain List */}
            <div className="flex-1 overflow-y-auto rounded-none border border-border bg-surface-0 p-2 custom-scrollbar">
              {filteredDomains.length === 0 ? (
                <div className="flex items-center justify-center py-12 text-[11px] font-medium text-muted-foreground">
                  No domains match &quot;{searchQuery}&quot;
                </div>
              ) : (
                <div className="space-y-1.5">
                  {filteredDomains.map((item, idx) => {
                    const subs = subdomainMap[getRootDomain(item.domain)] || [];
                    const hasSubs = subs.length > 1 || (subs.length === 1 && subs[0].fqdn !== item.domain);
                    const isExpanded = expandedDomain === item.domain;

                    return (
                      <div key={item.domain} className="group/domain">
                        <button
                          type="button"
                          aria-expanded={hasSubs ? isExpanded : undefined}
                          className={cn(
                            "flex w-full items-center gap-2 border px-2.5 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            isExpanded
                               ? "border-border-strong bg-surface-highlight"
                               : "border-transparent hover:bg-surface-highlight"
                          )}
                          onClick={() => setExpandedDomain(isExpanded ? null : item.domain)}
                        >
                          <span className="w-3 shrink-0 text-muted-foreground">
                            {hasSubs
                              ? (isExpanded ? <ChevronDown size={12} className="text-emerald-400" /> : <ChevronRight size={12} />)
                              : null
                            }
                          </span>
                          <span className="w-5 shrink-0 text-[10px] font-mono text-muted-foreground">{idx + 1}.</span>
                          <span className="flex-1 truncate text-[11px] font-semibold font-mono text-foreground transition-colors group-hover/domain:text-foreground-secondary" title={item.domain}>
                            {item.domain}
                          </span>
                           <span className="shrink-0 rounded-none border border-border bg-surface-1 px-2 py-0.5 text-[10px] font-bold font-mono tabular-nums text-foreground-secondary">
                            {item.hits.toLocaleString()} hits
                          </span>
                        </button>

                        {/* Relative Bar */}
                        <div className="mx-2 mb-1 mt-1 h-1 overflow-hidden rounded-full bg-surface-1">
                          <div
                            className={cn("h-full rounded-full transition-colors duration-500", isExpanded ? "bg-emerald-400" : "bg-emerald-500/40 group-hover/domain:bg-emerald-400")}
                            style={{ width: `${(item.hits / maxHits) * 100}%` }}
                          />
                        </div>

                        {/* Subdomain Drill-down */}
                        {isExpanded && hasSubs && (
                           <div className="mb-2 ml-5 mr-2 overflow-hidden rounded-none border border-border bg-surface-1">
                             <div className="flex items-center gap-1.5 border-b border-border bg-surface-0 px-3 py-1.5">
                              <Globe size={11} className="text-emerald-400" />
                              <span className="text-[10px] font-semibold tracking-tight text-foreground-secondary">Subdomain FQDN Breakdown</span>
                            </div>
                            <div className="divide-y divide-zinc-800/50">
                              {subs.map(sub => (
                                 <div key={sub.fqdn} className="group/sub flex items-center justify-between px-3 py-1.5 transition-colors hover:bg-surface-0">
                                  <span className="flex-1 truncate pr-2 text-[10px] font-mono text-foreground-secondary transition-colors group-hover/sub:text-foreground" title={sub.fqdn}>
                                    {sub.fqdn}
                                  </span>
                                  <div className="flex items-center gap-2 shrink-0">
                                    <span className="text-[10px] font-mono text-muted-foreground">{formatTime(sub.last)}</span>
                                    <span className="text-[9px] font-bold font-mono text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">
                                      ×{sub.count}
                                    </span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* ── RIGHT PANEL: Live DNS Log Stream ── */}
          <section className="flex flex-col gap-3 overflow-hidden border border-border bg-surface-1 p-3.5">
             <div className="flex items-center justify-between border-b border-border pb-2">
              <div className="flex items-center gap-2">
                <Time size={14} className="text-sky-400" />
                <h4 className="text-[11.5px] font-semibold tracking-tight text-foreground">Live Resolution Registry</h4>
                <span className="text-[9.5px] font-bold font-mono text-sky-400 bg-sky-500/10 border border-sky-500/25 px-1.5 py-0.5 rounded">
                  {filteredLogs.length} events
                </span>
              </div>
            </div>

            {/* Log search */}
            <div className="relative">
              <Search size={13} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={logSearch}
              onChange={e => setLogSearch(e.target.value)}
              aria-label="Filter DNS resolution logs"
              placeholder="Filter domain, client IP, or user..."
              className="w-full rounded-none border border-border bg-surface-0 py-1.5 pl-8 pr-3 text-[11px] font-mono text-foreground placeholder:text-muted-foreground focus:border-border-strong focus:outline-none focus:ring-1 focus:ring-ring transition-colors"
              />
            </div>

            {/* Log Table */}
            <div className="flex flex-1 flex-col overflow-hidden rounded-none border border-border bg-surface-0">
              <div className="flex-1 overflow-y-auto custom-scrollbar">
                <table className="w-full text-left text-[11px] border-collapse">
                  <thead className="sticky top-0 z-10 border-b border-border bg-surface-1">
                    <tr>
                      <th className="w-20 px-3 py-2 text-[10px] font-semibold tracking-tight text-foreground-secondary">Timestamp</th>
                      <th className="w-24 px-3 py-2 text-[10px] font-semibold tracking-tight text-foreground-secondary">Subscriber</th>
                      <th className="px-3 py-2 text-[10px] font-semibold tracking-tight text-foreground-secondary">FQDN Resolution</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/60">
                    {filteredLogs.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="px-4 py-10 text-center text-[11px] font-medium text-muted-foreground">
                          No resolution logs match &quot;{logSearch}&quot;
                        </td>
                      </tr>
                    ) : filteredLogs.map((log, idx) => (
                      <tr key={`${log.timestamp}-${idx}`} className="group transition-colors hover:bg-surface-highlight">
                        <td className="whitespace-nowrap px-3 py-2 text-[10px] font-mono text-muted-foreground">
                          {formatTime(log.timestamp)}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          <span className={cn(
                            "px-1.5 py-0.5 rounded font-bold font-mono text-[9px] border uppercase tracking-wider",
                            log.username && log.username !== 'Anonymous'
                              ? "bg-sky-500/10 border-sky-500/30 text-sky-400"
                              : "border-border bg-surface-1 text-muted-foreground"
                          )}>
                            {log.username || 'Anon'}
                          </span>
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-1.5">
                            <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                            <span className="max-w-[180px] truncate font-medium font-mono text-foreground transition-colors group-hover:text-foreground-secondary" title={log.domain}>
                              {log.domain}
                            </span>
                             <span className="shrink-0 rounded-none border border-border bg-surface-1 px-1 py-0.5 text-[8.5px] font-mono text-foreground-secondary">
                              {log.query_type}
                            </span>
                          </div>
                          <div className="mt-0.5 pl-3 text-[10px] font-mono text-muted-foreground">{log.client_ip}</div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

        </div>
      )}
    </div>
  );
}
// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Normalize DNS surfaces and make domain expansion keyboard-accessible.
// REASON  : Hardcoded dark cards and clickable div rows were inconsistent with the detail workspace and WCAG interaction semantics.
// IMPACT  : NAS detail DNS tab presentation and keyboard interaction only.
// REF     : NAS-UI-POLISH-2026-09-20
