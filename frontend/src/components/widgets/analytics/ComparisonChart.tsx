"use client";

import React, { useMemo } from "react";
import ReactECharts from "echarts-for-react";
import { Card } from "@/components/ui/Card";
import { BarChart3, TrendingUp } from "lucide-react";
import { Skeleton } from "@/components/ui/Skeleton";

interface ComparisonChartProps {
    data?: { name: string; download: number; upload: number }[];
    isLoading?: boolean;
    title?: string;
    subtitle?: string;
}

export function ComparisonChart({ 
    data, 
    isLoading, 
    title = "Performance Comparison",
    subtitle = "Analysis across multiple entities"
}: ComparisonChartProps) {
    
    const option = useMemo(() => ({
        tooltip: {
            trigger: "axis",
            axisPointer: { type: "shadow" },
            backgroundColor: "rgba(17, 24, 39, 0.9)",
            borderWidth: 0,
            textStyle: { color: "#fff", fontSize: 10 }
        },
        legend: {
            data: ["Download", "Upload"],
            textStyle: { color: "rgba(255,255,255,0.4)", fontSize: 10 },
            bottom: "0%"
        },
        grid: {
            top: "10%",
            left: "3%",
            right: "4%",
            bottom: "12%",
            containLabel: true
        },
        xAxis: {
            type: "value",
            splitLine: { lineStyle: { color: "rgba(255,255,255,0.05)" } },
            axisLabel: { color: "rgba(255,255,255,0.4)", fontSize: 9 }
        },
        yAxis: {
            type: "category",
            data: data?.map(d => d.name) || [],
            axisLabel: { color: "rgba(255,255,255,0.6)", fontSize: 10, fontWeight: "bold" },
            axisLine: { lineStyle: { color: "rgba(255,255,255,0.1)" } }
        },
        series: [
            {
                name: "Download",
                type: "bar",
                stack: "total",
                data: data?.map(d => d.download) || [],
                itemStyle: { color: "rgba(6,182,212,0.8)", borderRadius: [0, 4, 4, 0] },
                emphasis: { itemStyle: { color: "rgba(6,182,212,1)" } }
            },
            {
                name: "Upload",
                type: "bar",
                stack: "total",
                data: data?.map(d => d.upload) || [],
                itemStyle: { color: "rgba(16,185,129,0.8)", borderRadius: [0, 4, 4, 0] },
                emphasis: { itemStyle: { color: "rgba(16,185,129,1)" } }
            }
        ]
    }), [data]);

    return (
        <Card className="p-6 bg-surface-subtle/20 backdrop-blur-xl border-white/[0.03] flex flex-col h-full group relative overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/5 blur-[60px] rounded-full pointer-events-none" />
            
            <div className="flex items-center gap-4 mb-6 relative z-10">
                <div className="p-2.5 bg-emerald-500/10 rounded-xl border border-emerald-500/20">
                    <BarChart3 size={18} className="text-emerald-500" />
                </div>
                <div>
                    <h3 className="text-sm font-black uppercase tracking-widest text-emerald-500/80">{title}</h3>
                    <p className="text-[10px] font-bold text-muted-foreground/60">{subtitle}</p>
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
