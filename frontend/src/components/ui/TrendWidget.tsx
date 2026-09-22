// [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Allow observability consumers to align KPI value typography with their page baseline.
// REASON  : The shared widget default rendered Session KPI values at 24px while the verified NAS baseline uses 22px.
// IMPACT  : Optional KPI value presentation only; default TrendWidget rendering and telemetry data remain unchanged.
// REF     : RADIUS-SESSIONS-NAS-STRUCTURE-AUDIT-2026-09-19

// [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Normalize shared KPI geometry to the NAS observability density contract.
// REASON  : Rendered comparison found the shared widget using excessive internal gap and padding, making Session cards taller than NAS cards.
// IMPACT  : Shared KPI spacing, card height, and typography only; metric values, trends, and loading behavior remain unchanged.
// REF     : RADIUS-UI-LAYOUT-AUDIT-2026-09-19

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Normalize shared telemetry widget surfaces and status hierarchy.
// REASON  : TrendWidget used hardcoded surfaces, elevated shadows, rounded geometry, and transition-all.
// IMPACT  : Shared telemetry widgets only; trend calculations and data rendering remain unchanged.
// REF     : UI-CONSISTENCY-AUDIT-2026-09-17

// [2026-05-14] Antigravity
// CHANGE : Created reusable TrendWidget for high-density NOC telemetry
// REASON : Consistency and anti-redundancy across operational dashboards
// IMPACT : All observability grids (NAS, RADIUS, Policy)
// REF : NOC-OPERATIONAL-REDSIGN, WINBOX-UX-REDESIGN

"use client";

import React from 'react';
import { cn } from '@/lib/utils';

export interface TrendWidgetProps {
 title: string;
 value: string | number;
 unit?: string;
 trend?: number;
 negativeIsBad?: boolean;
 icon: React.ReactNode;
  loading?: boolean;
  data?: number[];
  description?: string;
  color?: 'success' | 'info' | 'live' | 'warning' | 'danger' | 'neutral';
  valueClassName?: string;
}

export function TrendWidget({ 
 title, 
 value, 
 unit,
 trend, 
 negativeIsBad = true, 
 icon, 
 loading,
  data,
  description,
  color = 'neutral',
  valueClassName
}: TrendWidgetProps) {
 const colors = {
 success: 'text-emerald-400',
 info: 'text-blue-400',
 live: 'text-emerald-400',
 warning: 'text-amber-400',
 danger: 'text-rose-400',
 neutral: 'text-foreground'
 };

 const iconColors = {
 success: 'text-emerald-400/70',
 info: 'text-blue-400/70',
 live: 'text-emerald-400/70',
 warning: 'text-amber-400/70',
 danger: 'text-rose-400/70',
 neutral: 'text-muted-foreground'
 };

 const getTrendClass = (t: number) => {
 if (t === 0) return "text-muted-foreground bg-surface-2 border-border";
 if (t > 0) return "text-success bg-success/10 border-success/20";
 if (negativeIsBad) return "text-destructive bg-destructive/10 border-destructive/20";
 return "text-warning bg-warning/10 border-warning/20";
 };

 // [2026-05-17] engineer@sistem.id
 // CHANGE : Restored contiguous high-density structure to TrendWidget cells without standalone borders.
 // Internal indicators like the trend badge now use rounded-[2px] for micro-precision.
 // REASON : User requested no gap separations to preserve the solid, dense, unified console bar.
 // IMPACT : All telemetry dashboards utilizing the TrendWidget component.
  if (loading) {
  return (
  <div data-testid="trend-widget" className="flex min-h-[118px] flex-col gap-4 border border-border bg-surface-1 p-3 shadow-none animate-pulse rounded-none">
 <div className="flex items-center justify-between">
 <div className="h-4 w-24 bg-surface-2 rounded-none" />
 </div>
 <div className="flex items-end justify-between">
 <div className="h-8 w-16 bg-surface-2 rounded-none" />
 <div className="h-6 w-16 bg-surface-2 rounded-none" />
 </div>
 </div>
 );
 }

  return (
  <div data-testid="trend-widget" className="flex min-h-[118px] flex-col gap-4 border border-border bg-surface-1 p-3 shadow-none transition-colors duration-200 hover:border-border-strong hover:bg-surface-highlight rounded-none">
  <div className="flex items-center justify-between">
  <div className="flex items-center gap-2">
 <span className={cn(iconColors[color])}>
 {icon}
 </span>
  <span className="text-[10px] font-semibold tracking-[0.08em] text-muted-foreground">
 {title}
 </span>
 </div>
 {trend !== undefined && (
 <div className={cn(
 "text-xs font-semibold tabular-nums px-1.5 py-0.5 rounded-none border",
 getTrendClass(trend)
 )}>
 {trend > 0 ? '+' : ''}{trend}%
 </div>
 )}
 </div>

  <div className="flex items-end justify-between gap-5">
 <div className="flex flex-col gap-0.5">
 <div className="flex items-baseline gap-1.5">
   <span className={cn("text-[22px] font-bold tabular-nums leading-none tracking-tight", valueClassName, color === 'neutral' ? 'text-foreground' : colors[color])}>
 {value}
 </span>
 {unit && (
 <span className="text-xs font-medium text-muted-foreground tracking-tight">
 {unit}
 </span>
 )}
 </div>
 {description && (
  <span className="mt-1 text-[10px] font-medium tabular-nums tracking-tight text-muted-foreground">
 {description}
 </span>
 )}
 </div>

 {data && data.length > 1 && (
 <div className="flex-1 h-8 max-w-[100px] relative opacity-40">
 {(() => {
 const rawMax = Math.max(...data);
 // Minimum scale floor of 5 to prevent tiny noise from looking like peaks
 const scaleMax = Math.max(rawMax, 5); 
 const allZero = data.every(v => v === 0);
 
 const points = data.map((d, i) => {
 const x = (i / (data.length - 1)) * 100;
 // If all zero, stay at bottom (40). Otherwise, scale relative to scaleMax.
 const y = allZero ? 40 : 40 - (d / scaleMax) * 35;
 return `${x} ${y}`;
 }).join(' L ');

 return (
 <svg className="w-full h-full overflow-visible" viewBox="0 0 100 40" preserveAspectRatio="none">
 <path
 d={`M ${points}`}
 fill="none"
 stroke="currentColor"
 strokeWidth="2.5"
 strokeLinecap="round"
 className={cn(colors[color])}
 />
 </svg>
 );
 })()}
 </div>
 )}
 </div>
 </div>
 );
}
