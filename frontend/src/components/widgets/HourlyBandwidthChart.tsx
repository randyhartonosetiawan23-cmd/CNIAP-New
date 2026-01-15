"use client";

import { GlassCard } from "@/components/ui/GlassCard";
import analyticsApi from "@/services/analyticsApi";
import * as echarts from "echarts";
import { Activity } from "lucide-react";
import { useEffect, useRef, useState } from "react";

interface HourlyBandwidthChartProps {
    hours?: number;
}

export function HourlyBandwidthChart({ hours = 24 }: HourlyBandwidthChartProps) {
    const chartRef = useRef<HTMLDivElement>(null);
    const chartInstanceRef = useRef<echarts.ECharts | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const loadData = async () => {
            try {
                const data = await analyticsApi.getHourlyStats(hours);

                if (!chartRef.current) return;

                // Initialize chart if needed
                if (!chartInstanceRef.current) {
                    chartInstanceRef.current = echarts.init(chartRef.current, "dark");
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
                                color: "#999",
                            },
                        },
                        backgroundColor: "rgba(0, 0, 0, 0.8)",
                        borderColor: "rgba(255, 255, 255, 0.2)",
                        textStyle: {
                            color: "#fff",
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
                            color: "#fff",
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
                                color: "rgba(255, 255, 255, 0.2)",
                            },
                        },
                        axisLabel: {
                            color: "#999",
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
                                    color: "rgba(59, 130, 246, 0.6)",
                                },
                            },
                            axisLabel: {
                                color: "#999",
                                formatter: "{value} MB",
                            },
                            splitLine: {
                                lineStyle: {
                                    color: "rgba(255, 255, 255, 0.1)",
                                },
                            },
                        },
                        {
                            type: "value",
                            name: "Sessions",
                            position: "right",
                            axisLine: {
                                lineStyle: {
                                    color: "rgba(168, 85, 247, 0.6)",
                                },
                            },
                            axisLabel: {
                                color: "#999",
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
                                color: "rgb(59, 130, 246)",
                            },
                            areaStyle: {
                                color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                                    { offset: 0, color: "rgba(59, 130, 246, 0.5)" },
                                    { offset: 1, color: "rgba(59, 130, 246, 0.05)" },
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
                                color: "rgb(168, 85, 247)",
                            },
                            areaStyle: {
                                color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                                    { offset: 0, color: "rgba(168, 85, 247, 0.3)" },
                                    { offset: 1, color: "rgba(168, 85, 247, 0.05)" },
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
    }, [hours]);

    if (loading) {
        return (
            <GlassCard className="p-6">
                <div className="flex items-center gap-2 mb-4">
                    <Activity className="w-5 h-5 text-blue-400" />
                    <h3 className="text-lg font-bold text-white">Hourly Bandwidth</h3>
                    <span className="ml-auto text-xs text-gray-500">Last {hours}h</span>
                </div>
                <div className="h-75 flex items-center justify-center">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-400" />
                </div>
            </GlassCard>
        );
    }

    if (error) {
        return (
            <GlassCard className="p-6">
                <div className="flex items-center gap-2 mb-4">
                    <Activity className="w-5 h-5 text-blue-400" />
                    <h3 className="text-lg font-bold text-white">Hourly Bandwidth</h3>
                    <span className="ml-auto text-xs text-gray-500">Last {hours}h</span>
                </div>
                <div className="h-75 flex items-center justify-center text-gray-400">
                    {error}
                </div>
            </GlassCard>
        );
    }

    return (
        <GlassCard className="p-6">
            <div className="flex items-center gap-2 mb-4">
                <Activity className="w-5 h-5 text-blue-400" />
                <h3 className="text-lg font-bold text-white">Hourly Bandwidth</h3>
                <span className="ml-auto text-xs text-gray-500">Last {hours}h</span>
            </div>
            <div ref={chartRef} className="h-75" />
        </GlassCard>
    );
}
