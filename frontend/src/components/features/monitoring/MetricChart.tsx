"use client";

import { apiFetch } from "@/lib/api-client";
import { useCallback, useEffect, useState } from "react";
import {
    CartesianGrid,
    Legend,
    Line,
    LineChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";
import { Card } from "@/components/ui/Card";
import { WidgetStates } from "@/components/widgets/states/WidgetStates";
import { ChartContainer } from "@/components/ui/ChartContainer";

// =============================================================================
// TYPES
// =============================================================================

interface DataPoint {
    timestamp: number;
    value: number;
}

interface Series {
    key: string;
    name: string;
    data: DataPoint[];
}

interface GraphData {
    host_id: string;
    period_hours: number;
    series: Series[];
    generated_at: string;
}

interface MetricChartProps {
    hostId: string;
    title?: string;
    itemKeys?: string[];
    periodHours?: number;
    height?: number;
    className?: string;
}

interface TooltipEntry {
    dataKey: string;
    color: string;
    name: string;
    value: number;
}

const MetricTooltip = ({ active, payload, label }: { active?: boolean; payload?: TooltipEntry[]; label?: string }) => {
    if (!active || !payload || payload.length === 0) return null;

    return (
        <div className="rounded-lg border border-border/40 bg-background/90 px-3 py-2 text-xs shadow-xl backdrop-blur">
            <div className="mb-1 text-[10px] font-semibold text-foreground">{label}</div>
            <div className="space-y-1">
                {payload.map((entry) => (
                    <div key={String(entry.dataKey)} className="flex items-center justify-between gap-3">
                        <span className="flex items-center gap-2 text-[11px] text-foreground-muted">
                            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} />
                            {entry.name}
                        </span>
                        <span className="font-semibold text-foreground">{entry.value}</span>
                    </div>
                ))}
            </div>
        </div>
    );
};

// =============================================================================
// COLORS
// =============================================================================

const CHART_COLORS = [
    "#10b981", // Green
    "#3b82f6", // Blue
    "#f59e0b", // Amber
    "#ef4444", // Red
    "#8b5cf6", // Purple
    "#06b6d4", // Cyan
];

// =============================================================================
// PERIOD SELECTOR
// =============================================================================

const PERIODS = [
    { label: "1H", hours: 1 },
    { label: "6H", hours: 6 },
    { label: "24H", hours: 24 },
    { label: "7D", hours: 168 },
];

// =============================================================================
// COMPONENT
// =============================================================================

/**
 * Metric Chart Component.
 *
 * Displays Zabbix metrics in a responsive line chart.
 *
 * @param hostId - Zabbix Host ID
 * @param itemKeys - Array of Zabbix item keys to display
 * @param periodHours - Initial time period in hours
 */
export function MetricChart({
    hostId,
    title = "Host Metrics",
    itemKeys,
    periodHours = 24,
    height = 300,
    className = "",
}: MetricChartProps) {
    const [data, setData] = useState<GraphData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [selectedPeriod, setSelectedPeriod] = useState(periodHours);

    const fetchData = useCallback(async () => {
        setLoading(true);
        setError(null);

        try {
            let url = `/zabbix/hosts/${hostId}/graphs?period_hours=${selectedPeriod}`;
            if (itemKeys && itemKeys.length > 0) {
                url += `&item_keys=${encodeURIComponent(itemKeys.join(","))}`;
            }

            const graphData = await apiFetch<GraphData>(url);
            setData(graphData);
        } catch {
            setError("Failed to load data");
        } finally {
            setLoading(false);
        }
    }, [hostId, selectedPeriod, itemKeys]);

    useEffect(() => {
        const initialTimer = setTimeout(() => {
            void fetchData();
        }, 0);
        return () => clearTimeout(initialTimer);
    }, [fetchData]);

    // Transform data for Recharts
    const chartData = data?.series.length
        ? data.series[0].data.map((point, index) => {
            const result: Record<string, number | string> = {
                timestamp: point.timestamp,
                time: new Date(point.timestamp).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                }),
            };

            data.series.forEach((series) => {
                const seriesPoint = series.data[index];
                if (seriesPoint) {
                    result[series.key] = Math.round(seriesPoint.value * 100) / 100;
                }
            });

            return result;
        })
        : [];

    return (
        <Card className={`p-4 ${className}`}>
            <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-foreground">{title}</h3>

                <div className="flex gap-1">
                    {PERIODS.map((period) => (
                        <button
                            key={period.hours}
                            onClick={() => setSelectedPeriod(period.hours)}
                            className={`px-2 py-1 text-xs rounded transition-colors ${selectedPeriod === period.hours
                                ? "bg-primary text-white"
                                : "bg-background-secondary text-foreground-muted hover:bg-background-tertiary"
                                }`}
                        >
                            {period.label}
                        </button>
                    ))}
                </div>
            </div>

            {loading ? (
                <div
                    className="flex items-center justify-center"
                    style={{ height }}
                >
                    <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-primary"></div>
                </div>
            ) : error ? (
                <div
                    className="flex items-center justify-center text-warning"
                    style={{ height }}
                >
                    {error}
                </div>
            ) : chartData.length > 0 ? (
                <ChartContainer height={height}>
                    <ResponsiveContainer width="100%" height="100%">
                        <LineChart
                            data={chartData}
                            margin={{ top: 5, right: 20, left: 0, bottom: 5 }}
                        >
                            <CartesianGrid
                                strokeDasharray="3 3"
                                stroke="var(--color-border)"
                                opacity={0.3}
                            />
                            <XAxis
                                dataKey="time"
                                tick={{ fill: "var(--color-foreground-muted)", fontSize: 11 }}
                                stroke="var(--color-border)"
                            />
                            <YAxis
                                tick={{ fill: "var(--color-foreground-muted)", fontSize: 11 }}
                                stroke="var(--color-border)"
                            />
                            <Tooltip
                                content={<MetricTooltip />}
                            />
                            <Legend
                                iconType="circle"
                                iconSize={8}
                                formatter={(value, entry) => (
                                    <span className="text-xs font-medium" style={{ color: entry?.color }}>
                                        {value}
                                    </span>
                                )}
                            />
                            {data?.series.map((series, index) => (
                                <Line
                                    key={series.key}
                                    type="monotone"
                                    dataKey={series.key}
                                    name={series.name}
                                    stroke={CHART_COLORS[index % CHART_COLORS.length]}
                                    strokeWidth={2}
                                    dot={false}
                                    activeDot={{ r: 4 }}
                                />
                            ))}
                        </LineChart>
                    </ResponsiveContainer>
                </ChartContainer>
            ) : (
                <div style={{ height }} className="flex items-center justify-center">
                    <WidgetStates.Empty
                        variant="no-data"
                        title="No Metric Data"
                        message="No metrics gathered for this period."
                        help="Check Zabbix agent status and time range."
                    />
                </div>
            )}

            {data && (
                <div className="mt-2 text-xs text-foreground-muted text-right">
                    Updated: {new Date(data.generated_at).toLocaleString()}
                </div>
            )}
        </Card>
    );
}

export default MetricChart;
