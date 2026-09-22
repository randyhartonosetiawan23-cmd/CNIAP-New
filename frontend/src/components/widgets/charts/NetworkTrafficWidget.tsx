// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Route icon imports through the application icon registry.
// REASON  : Centralize Tabler icon usage behind the application icon registry.
// IMPACT  : Frontend icon source boundary only; component behavior remains unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17

"use client";

import { useMemo } from "react";
import { ArrowDownCircle, ArrowUpCircle } from "@/lib/icons";
import type { BaseWidgetProps } from "@/types/widget-base";
import { LineChart } from "@/components/charts/EnhancedCharts";
import { ConfigurableWidget } from "@/components/widgets/config/ConfigurableWidget";
import type { LineChartData } from "@/components/charts/EnhancedCharts";
import { useWidgetData } from "@/hooks/useWidgetData";
import { apiFetch } from "@/lib/api-client";
import { WidgetStates } from "@/components/widgets/states/WidgetStates";

interface TrafficPoint {
 timestamp: string;
 download_mbps: number;
 upload_mbps: number;
}

interface TrafficResponse {
 timeseries: TrafficPoint[];
 current_download_mbps: number;
 current_upload_mbps: number;
 peak_download_mbps: number;
 peak_upload_mbps: number;
 total_transferred_mb?: number;
 source?: "radacct" | "netflow" | string;
 calculation_method?: string;
 is_estimated?: boolean;
 sample_interval_seconds?: number;
 window_seconds?: number;
}

const COLOR_SCHEMES: Record<string, { primary: string; secondary: string; bgPrimary: string; bgSecondary: string }> = {
 blue: { primary: '#22d3ee', secondary: '#3b82f6', bgPrimary: 'rgba(34,211,238,0.12)', bgSecondary: 'rgba(59,130,246,0.12)' },
 green: { primary: '#34d399', secondary: '#10b981', bgPrimary: 'rgba(52,211,153,0.12)', bgSecondary: 'rgba(16,185,129,0.12)' },
 red: { primary: '#fb7185', secondary: '#ef4444', bgPrimary: 'rgba(251,113,133,0.12)', bgSecondary: 'rgba(239,68,68,0.12)' },
 amber: { primary: '#f59e0b', secondary: '#fbbf24', bgPrimary: 'rgba(245,158,11,0.14)', bgSecondary: 'rgba(251,191,36,0.14)' },
 purple: { primary: '#a855f7', secondary: '#6366f1', bgPrimary: 'rgba(168,85,247,0.12)', bgSecondary: 'rgba(99,102,241,0.12)' },
 cyan: { primary: '#06b6d4', secondary: '#22d3ee', bgPrimary: 'rgba(6,182,212,0.12)', bgSecondary: 'rgba(34,211,238,0.12)' },
 indigo: { primary: '#6366f1', secondary: '#4f46e5', bgPrimary: 'rgba(99,102,241,0.12)', bgSecondary: 'rgba(79,70,229,0.12)' },
 pink: { primary: '#ec4899', secondary: '#f472b6', bgPrimary: 'rgba(236,72,153,0.12)', bgSecondary: 'rgba(244,114,182,0.12)' },
};

// Format bandwidth untuk display yang jelas
function formatBandwidth(mbps: number): string {
 if (mbps >= 1000) {
 return `${(mbps / 1000).toFixed(2)} Gbps`;
 } else if (mbps >= 1) {
 return `${mbps.toFixed(2)} Mbps`;
 } else {
 return `${(mbps * 1000).toFixed(0)} Kbps`;
 }
}

export function NetworkTrafficWidget(props: BaseWidgetProps) {
 const { data, state, refresh } = useWidgetData<TrafficResponse>({
 fetchFn: () => apiFetch<TrafficResponse>("/dashboard/data/traffic"),
 refreshInterval: props.config?.refreshInterval || 5,
 queryKey: ["network-traffic", props.id],
 });

 const palette = COLOR_SCHEMES[props.config?.colorScheme || 'blue'] || COLOR_SCHEMES.blue;

 // Transform data untuk chart dengan labels yang jelas
 const { chartData, xAxisData, subtitle } = useMemo(() => {
 if (!data || !data.timeseries || data.timeseries.length === 0) {
 return {
 chartData: [],
 xAxisData: [],
 subtitle: "No data available"
 };
 }

 const downloadData = data.timeseries.map(d => d.download_mbps);
 const uploadData = data.timeseries.map(d => d.upload_mbps);
 // [DATE: 2026-07-06] [randyhartonosetiawan23@mhs.politala.ac.id]
 // CHANGE  : Use backend HH:mm bucket labels directly instead of Date parsing.
 // REASON  : Backend returns time-only labels; new Date("HH:mm") is invalid in browsers.
 // IMPACT  : NetworkTrafficWidget chart axis accuracy.
 // REF     : none
 const timestamps = data.timeseries.map(d => d.timestamp);

 const currentDown = data.current_download_mbps;
 const currentUp = data.current_upload_mbps;

 return {
 chartData: [
 {
 name: '↓ Download',
 data: downloadData,
 smooth: true,
 areaStyle: true,
 color: palette.primary,
 },
 {
 name: '↑ Upload',
 data: uploadData,
 smooth: true,
 areaStyle: true,
 color: palette.secondary,
 },
 ] as LineChartData[],
 xAxisData: timestamps,
 subtitle: `Current: ${formatBandwidth(currentDown)} ↓ | ${formatBandwidth(currentUp)} ↑`
 };
 }, [data, palette]);

 return (
 <ConfigurableWidget
 id={props.id}
 widgetId={props.id}
 widgetType="chart"
 title={props.config?.title || "Real-time Network Traffic"}
 state={state}
 onRefresh={refresh}
 defaultConfig={{
 timeRange: { label: 'Last 5 minutes', value: '5m', duration: 300 },
 refreshInterval: 5,
 colorScheme: 'blue',
 showLegend: true,
 showGrid: true,
 height: 320,
 }}
 >
 {(config, widgetState) => (
 widgetState.status === 'loading' ? (
 <div className="h-64 flex items-center justify-center">
 <div className="text-xs text-muted-foreground animate-pulse">Loading traffic data...</div>
 </div>
 ) : widgetState.status === 'error' ? (
 <div className="h-64">
 <WidgetStates.Error
 title="Traffic data unavailable"
 error={widgetState.error?.message || "Failed to fetch traffic data."}
 retry={refresh}
 />
 </div>
 ) : data && data.timeseries && data.timeseries.length > 0 ? (
 <div className="space-y-3">
 {/* Stats Summary */}
 <div className="grid grid-cols-2 gap-3 px-4">
 <div className="flex items-center gap-2 p-3 rounded-lg" style={{ backgroundColor: palette.bgPrimary, border: `1px solid ${palette.bgPrimary}` }}>
 <ArrowDownCircle className="w-5 h-5" style={{ color: palette.primary }} />
 <div>
 <p className="text-xs text-muted-foreground">Download</p>
 <p className="text-lg font-bold" style={{ color: palette.primary }}>
 {formatBandwidth(data.current_download_mbps)}
 </p>
 <p className="text-xs text-muted-foreground">
 Peak: {formatBandwidth(data.peak_download_mbps)}
 </p>
 </div>
 </div>
 <div className="flex items-center gap-2 p-3 rounded-lg" style={{ backgroundColor: palette.bgSecondary, border: `1px solid ${palette.bgSecondary}` }}>
 <ArrowUpCircle className="w-5 h-5" style={{ color: palette.secondary }} />
 <div>
 <p className="text-xs text-muted-foreground">Upload</p>
 <p className="text-lg font-bold" style={{ color: palette.secondary }}>
 {formatBandwidth(data.current_upload_mbps)}
 </p>
 <p className="text-xs text-muted-foreground">
 Peak: {formatBandwidth(data.peak_upload_mbps)}
 </p>
 </div>
 </div>
 </div>

 <div className="px-4 text-xs text-muted-foreground">{subtitle}</div>

 <div className="mx-4 rounded-lg border border-zinc-800 bg-black/20 px-3 py-2 text-[11px] text-zinc-400">
 <span className="font-semibold text-zinc-300">Source:</span>{" "}
 {data.source === "netflow" ? "NetFlow/IPFIX" : "RADIUS Accounting"}
 {data.is_estimated !== false && <span> · Estimated via session overlap</span>}
 {data.sample_interval_seconds && <span> · Bucket {data.sample_interval_seconds}s</span>}
 {data.total_transferred_mb !== undefined && <span> · Total {data.total_transferred_mb.toFixed(2)} MB</span>}
 </div>

 {/* Chart */}
 <LineChart
 data={chartData}
 xAxis={xAxisData}
 title=""
 subtitle=""
 height={config.height || 320}
 showLegend={config.showLegend}
 showGrid={config.showGrid}
 />
 </div>
 ) : (
 <div className="h-64">
 <WidgetStates.NoTraffic />
 </div>
 )
 )}
 </ConfigurableWidget>
 );
}

export default NetworkTrafficWidget;
