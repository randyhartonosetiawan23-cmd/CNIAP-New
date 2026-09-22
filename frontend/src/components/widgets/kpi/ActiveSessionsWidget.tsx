// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Route icon imports through the application icon registry.
// REASON  : Centralize Tabler icon usage behind the application icon registry.
// IMPACT  : Frontend icon source boundary only; component behavior remains unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17

/**
 * Active Sessions Widget - CNIAP v2 (Enhanced)
 * 
 * Real-time display of active user sessions with EnhancedKPICard
 * featuring sparklines, trends, and professional styling.
 */

"use client";

import React, { useMemo } from "react";
import { Users } from "@/lib/icons";
import { useWidgetData } from "@/hooks/useWidgetData";
import { apiFetch } from "@/lib/api-client";
import { EnhancedKPICard } from "@/components/widgets/enhanced/EnhancedKPICard";
import type { KPIMetric } from "@/components/widgets/enhanced/EnhancedKPICard";
import type { BaseWidgetProps } from "@/types/widget-base";
import { ConfigurableWidget } from "@/components/widgets/config/ConfigurableWidget";
import { WidgetStates } from "@/components/widgets/states/WidgetStates";

interface SessionStats {
 total_active: number;
 peak_today: number;
 avg_duration_minutes: number;
 trend_percentage: number;
 by_type: {
 wifi: number;
 wired: number;
 vpn: number;
 };
 by_location: {
 name: string;
 count: number;
 }[];
 history?: number[]; // Sparkline data (last 10 data points)
}

export function ActiveSessionsWidget(props: BaseWidgetProps) {
 const { data, state, refresh } = useWidgetData<SessionStats>({
 fetchFn: () => apiFetch<SessionStats>("/dashboard/data/sessions-summary"),
 refreshInterval: props.config?.refreshInterval || 15,
 queryKey: ["sessions-summary", props.id],
 });

 // [DATE: 2026-07-06] [randyhartonosetiawan23@mhs.politala.ac.id]
 // CHANGE  : Keep zero-session data visible, clamp derived trend baseline, and surface real NAS locations.
 // REASON  : Zero active sessions is valid telemetry; negative previous values and hidden locations mislead operators.
 // IMPACT  : ActiveSessionsWidget operational accuracy and UX.
 // REF     : none
 const locationSummary = useMemo(() => {
 if (!data?.by_location?.length) return "No active NAS location";
 return data.by_location
 .slice(0, 3)
 .map((location) => `${location.name}: ${location.count}`)
 .join(" · ");
 }, [data]);

 // Transform data to KPIMetric format
 const metric: KPIMetric | undefined = useMemo(() => {
 if (!data) return undefined;
 const previousValue = Math.max(
 0,
 Math.round(data.total_active * (1 - data.trend_percentage / 100)),
 );

 return {
 label: 'Active Sessions',
 value: data.total_active,
 previousValue,
 unit: 'sessions',
 icon: Users,
 color: 'blue',
 sparklineData: data.history || [],
 target: data.peak_today,
 subtitle: `${data.by_type?.wifi || 0} WiFi, ${data.by_type?.wired || 0} Wired, ${data.by_type?.vpn || 0} VPN`,
 };
 }, [data]);

 const resolveColorScheme = (scheme?: string): KPIMetric['color'] | undefined => {
 const allowed: KPIMetric['color'][] = ['blue', 'green', 'red', 'amber', 'purple', 'cyan'];
 return allowed.includes(scheme as KPIMetric['color']) ? (scheme as KPIMetric['color']) : undefined;
 };

 return (
 <ConfigurableWidget
 id={props.id}
 widgetId={props.id}
 widgetType="kpi"
 title={props.config?.title || "Active Sessions"}
 state={state}
 onRefresh={refresh}
 defaultConfig={{
 timeRange: { label: 'Last 15 minutes', value: '15m', duration: 900 },
 refreshInterval: 15,
 colorScheme: 'blue',
 }}
 >
 {(config, widgetState) => (
 widgetState.status === 'loading' ? (
 <div className="p-6">
 <div className="text-xs text-muted-foreground animate-pulse">Loading session data...</div>
 </div>
 ) : widgetState.status === 'error' ? (
 <WidgetStates.Empty
 title="Session data unavailable"
 message={widgetState.error?.message || "Failed to fetch session data."}
 help="Check RADIUS/AAA data source connectivity."
 tips={["Verify RADIUS server status.", "Check database connectivity."]}
 />
 ) : metric ? (
 <div className="space-y-3">
 <EnhancedKPICard
 metric={{
 ...metric,
 color: resolveColorScheme(config.colorScheme) || 'blue',
 }}
 variant="detailed"
 showSparkline
 showTrend
 />
 <div className="rounded-xl border border-zinc-800 bg-black/20 px-4 py-3">
 <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Active NAS locations</p>
 <p className="mt-1 text-xs font-medium text-zinc-200">{locationSummary}</p>
 </div>
 </div>
 ) : (
 <WidgetStates.Empty
 title="No session data"
 message="Session metrics are not available for the selected scope."
 help="Verify the RADIUS/AAA data source and time range."
 tips={["Check collector connectivity.", "Expand the time range to include recent activity."]}
 />
 )
 )}
 </ConfigurableWidget>
 );
}

export default ActiveSessionsWidget;
