"use client";

import React, { useMemo } from "react";
import ReactECharts from "echarts-for-react";
import { Card } from "@/components/ui/Card";
import { Clock } from "lucide-react";
import { Skeleton } from "@/components/ui/Skeleton";

interface UsageHeatmapProps {
    data?: { hour: number; day: number; value: number }[];
    isLoading?: boolean;
    title?: string;
}

export function UsageHeatmap({ data, isLoading, title = "Network Activity Heatmap" }: UsageHeatmapProps) {
    const days = useMemo(() => ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], []);
    const hours = useMemo(() => Array.from({ length: 24 }, (_, i) => `${i}:00`), []);

    const option = useMemo(() => ({
        tooltip: {
            position: "top",
            backgroundColor: "rgba(17, 24, 39, 0.9)",
            borderWidth: 0,
            textStyle: { color: "#fff", fontSize: 10 },
            formatter: (params: { value: [number, number, number] }) => {
                return `${days[params.value[1]]} ${params.value[0]}:00<br/>Usage: <b>${params.value[2].toFixed(2)} MiB</b>`;
            }
        },
        grid: {
            top: "10%",
            bottom: "15%",
            left: "8%",
            right: "2%",
        },
        xAxis: {
            type: "category",
            data: hours,
            splitArea: { show: true },
            axisLabel: { color: "rgba(255,255,255,0.4)", fontSize: 9 },
            axisLine: { show: false },
        },
        yAxis: {
            type: "category",
            data: days,
            splitArea: { show: true },
            axisLabel: { color: "rgba(255,255,255,0.4)", fontSize: 9 },
            axisLine: { show: false },
        },
        visualMap: {
            min: 0,
            max: 100,
            calculable: true,
            orient: "horizontal",
            left: "center",
            bottom: "0%",
            inRange: {
                color: ["rgba(6,182,212,0.1)", "rgba(6,182,212,0.4)", "rgba(6,182,212,0.8)", "rgba(34,211,238,1)"]
            },
            textStyle: { color: "rgba(255,255,255,0.4)", fontSize: 9 }
        },
        series: [
            {
                name: "Usage",
                type: "heatmap",
                data: data?.map(item => [item.hour, item.day, item.value]) || [],
                label: { show: false },
                emphasis: {
                    itemStyle: {
                        shadowBlur: 10,
                        shadowColor: "rgba(0, 0, 0, 0.5)"
                    }
                }
            }
        ]
    }), [data, days, hours]);

    return (
        <Card className="p-4 md:p-6 bg-surface-subtle/20 backdrop-blur-xl border-white/[0.03] flex flex-col h-full group relative overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 blur-[60px] rounded-full pointer-events-none" />
            
            <div className="flex items-center gap-4 mb-6 relative z-10">
                <div className="p-2.5 bg-primary/10 rounded-xl border border-primary/20">
                    <Clock size={18} className="text-primary" />
                </div>
                <div>
                    <h3 className="text-sm font-black uppercase tracking-widest text-primary/80">{title}</h3>
                    <p className="text-[10px] font-bold text-muted-foreground/60">Hourly distribution of network load</p>
                </div>
            </div>

            <div className="flex-1 min-h-[300px] relative z-10">
                {isLoading ? (
                    <div className="w-full h-full flex flex-col gap-2">
                        <Skeleton className="w-full h-full rounded-xl opacity-20" />
                    </div>
                ) : (
                    <ReactECharts 
                        option={option} 
                        style={{ height: "100%", width: "100%" }}
                        theme="dark"
                    />
                )}
            </div>
        </Card>
    );
}
