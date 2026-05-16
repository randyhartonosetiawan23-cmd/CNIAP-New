"use client";

import { Card } from "@/components/ui/Card";
import analyticsApi from "@/services/analytics-api";
import * as echarts from "echarts";
import { Activity } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { WidgetTheme } from "@/styles/widget-themes";

export interface HourlyBandwidthChartProps {
    hours?: number;
    chromeless?: boolean;
    start_time?: string;
    end_time?: string;
}

function HourlyBandwidthHeader({ hours }: { hours: number }) {
    return (
        <div className="flex items-center gap-2 mb-4">
            <Activity className="w-5 h-5 text-blue-400" />
            <h3 className="text-lg font-bold text-white">Hourly Bandwidth</h3>
            <span className="ml-auto text-xs text-gray-500">Last {hours}h</span>
        </div>
    );
}

export function HourlyBandwidthChart({ 
    hours = 24, 
    chromeless, 
    start_time, 
    end_time 
}: HourlyBandwidthChartProps) {
    const chartRef = useRef<HTMLDivElement>(null);
    const chartInstanceRef = useRef<echarts.ECharts | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const loadData = async () => {
            try {
                const bandwidthColor = WidgetTheme.colors.brand.primary[500];
                const sessionsColor = WidgetTheme.colors.brand.accent[500];
                
                // Use props if provided, fallback to legacy hours logic
                const data = start_time && end_time 
                    ? await analyticsApi.getHourlyStats(24, start_time, end_time)
                    : await analyticsApi.getHourlyStats(hours);

                if (!chartRef.current) return;

                // Initialize chart if needed
                if (!chartInstanceRef.current) {
                    // [2026-05-16] engineer@sistem.id
                    // CHANGE  : Explicitly pass { renderer: 'canvas' } to ECharts init.
                    // REASON  : Optimize rendering by forcing GPU-accelerated canvas rendering in HourlyBandwidthChart widget.
                    // IMPACT  : HourlyBandwidthChart widget rendering performance
                    // REF     : none
                    chartInstanceRef.current = echarts.init(chartRef.current, "dark", {
                        renderer: "canvas",
                    });
                }

                const chart = chartInstanceRef.current;

                // Prepare data
                const timeLabels = data.map((stat) => {
                    const date = new Date(stat.period_start);
                    return date.toLocaleString("en-US", {
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                    });
                });

                const bandwidthData = data.map((stat) =>
                    (stat.total_bandwidth / (1024 * 1024)).toFixed(2) // Convert to MB
                );

                const sessionData = data.map((stat) => stat.session_count);

                const option: echarts.EChartsOption = {
                    backgroundColor: "transparent",
                    tooltip: {
                        trigger: "axis",
                        axisPointer: {
                            type: "cross",
                            crossStyle: {
                                color: "var(--color-foreground-muted)",
                            },
                        },
                        backgroundColor: "var(--color-card)",
                        borderColor: "var(--color-border)",
                        textStyle: {
                            color: "var(--color-foreground)",
                        },
                        formatter: (params: unknown) => {
                            const p = Array.isArray(params) ? params : [params];
                            type TooltipItem = { axisValue?: string; seriesName?: string; value?: number; color?: string };
                            let result = `<div style="font-weight: bold; margin-bottom: 5px;">${(p[0] as TooltipItem)?.axisValue}</div>`;
                            p.forEach((item: unknown) => {
                                const formattedItem = item as TooltipItem;
                                const value = formattedItem.seriesName === "Bandwidth"
                                    ? `${formattedItem.value} MB`
                                    : `${formattedItem.value} sessions`;
                                result += `
                                    <div style="display: flex; align-items: center; gap: 8px;">
                                        <span style="display: inline-block; width: 10px; height: 10px; border-radius: 50%; background: ${formattedItem.color};"></span>
                                        <span>${formattedItem.seriesName}: <strong>${value}</strong></span>
                                    </div>
                                `;
                            });
                            return result;
                        },
                    },
                    legend: {
                        data: ["Bandwidth", "Sessions"],
                        textStyle: {
                            color: "var(--color-foreground-muted)",
                        },
                        top: 10,
                    },
                    grid: {
                        left: "3%",
                        right: "4%",
                        bottom: "3%",
                        top: "15%",
                        containLabel: true,
                    },
                    xAxis: {
                        type: "category",
                        boundaryGap: false,
                        data: timeLabels,
                        axisLine: {
                            lineStyle: {
                                color: "var(--color-border)",
                            },
                        },
                        axisLabel: {
                            color: "var(--color-foreground-muted)",
                            rotate: 45,
                            fontSize: 10,
                        },
                    },
                    yAxis: [
                        {
                            type: "value",
                            name: "Bandwidth (MB)",
                            position: "left",
                            axisLine: {
                                lineStyle: {
                                    color: `${bandwidthColor}80`,
                                },
                            },
                            axisLabel: {
                                color: "var(--color-foreground-muted)",
                                formatter: "{value} MB",
                            },
                            splitLine: {
                                lineStyle: {
                                    color: "var(--color-border)",
                                },
                            },
                        },
                        {
                            type: "value",
                            name: "Sessions",
                            position: "right",
                            axisLine: {
                                lineStyle: {
                                    color: `${sessionsColor}80`,
                                },
                            },
                            axisLabel: {
                                color: "var(--color-foreground-muted)",
                            },
                            splitLine: {
                                show: false,
                            },
                        },
                    ],
                    series: [
                        {
                            name: "Bandwidth",
                            type: "line",
                            smooth: true,
                            data: bandwidthData,
                            itemStyle: {
                                color: bandwidthColor,
                            },
                            areaStyle: {
                                color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                                    { offset: 0, color: `${bandwidthColor}80` },
                                    { offset: 1, color: `${bandwidthColor}10` },
                                ]),
                            },
                            emphasis: {
                                focus: "series",
                            },
                        },
                        {
                            name: "Sessions",
                            type: "line",
                            smooth: true,
                            yAxisIndex: 1,
                            data: sessionData,
                            itemStyle: {
                                color: sessionsColor,
                            },
                            areaStyle: {
                                color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                                    { offset: 0, color: `${sessionsColor}60` },
                                    { offset: 1, color: `${sessionsColor}10` },
                                ]),
                            },
                            emphasis: {
                                focus: "series",
                            },
                        },
                    ],
                };

                chart.setOption(option);
                setError(null);
            } catch (err) {
                console.error("Failed to load hourly stats:", err);
                setError("Failed to load data");
            } finally {
                setLoading(false);
            }
        };

        loadData();

        // Refresh every 5 minutes
        const interval = setInterval(loadData, 5 * 60 * 1000);

        // Handle resize
        const handleResize = () => {
            chartInstanceRef.current?.resize();
        };
        window.addEventListener("resize", handleResize);

        return () => {
            clearInterval(interval);
            window.removeEventListener("resize", handleResize);
            chartInstanceRef.current?.dispose();
            chartInstanceRef.current = null;
        };
    }, [hours, start_time, end_time]);

    if (loading) {
        if (chromeless) {
            return (
                <div className="h-full flex flex-col p-4">
                    {/* Skip Header if chromeless, container typically has it. But this widget has specific stats. */}
                    {/* However, the widget title is usually handled by container. */}
                    {/* Let's render header ONLY if not chromeless, OR if we really need the 'Last Xh' info. */}
                    {/* Container usually has title. 'Last Xh' is detailed info. We might want to keep it or move it. */}
                    {/* For now, let's keep it simple: chromeless means NO CARD WRAPPER. Content is 100% height. */}
                    <div className="h-full flex items-center justify-center">
                        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-400" />
                    </div>
                </div>
            );
        }
        return (
            <Card className="p-6">
                <HourlyBandwidthHeader hours={hours} />
                <div className="h-75 flex items-center justify-center">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-400" />
                </div>
            </Card>
        );
    }

    if (error) {
        if (chromeless) {
            return (
                <div className="h-full flex flex-col p-4">
                    <div className="h-full flex items-center justify-center text-gray-400">
                        {error}
                    </div>
                </div>
            );
        }
        return (
            <Card className="p-6">
                <HourlyBandwidthHeader hours={hours} />
                <div className="h-75 flex items-center justify-center text-gray-400">
                    {error}
                </div>
            </Card>
        );
    }

    if (chromeless) {
        return (
            <div className="h-full flex flex-col p-4">
                {/* Note: We skip Header here assuming Container handles title. 
                   But we loose 'Last 24h' context. 
                   Ideally, we'd render a sub-header or just the chart. */}
                <div ref={chartRef} className="flex-1 min-h-0" />
            </div>
        );
    }

    return (
        <Card className="p-6">
            <HourlyBandwidthHeader hours={hours} />
            <div ref={chartRef} className="h-75" />
        </Card>
    );
}
