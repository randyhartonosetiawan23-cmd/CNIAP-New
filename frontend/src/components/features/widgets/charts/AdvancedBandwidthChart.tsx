"use client";

import { useMemo } from "react";
import { formatBytes } from "@/utils/format";
import { Charts } from "@/components/charts/EnhancedCharts";

interface BandwidthSeries {
    name: string;
    in: { timestamp: number; value: number }[];
    out: { timestamp: number; value: number }[];
}

export function AdvancedBandwidthChart({ series }: { series: BandwidthSeries }) {

    // Merge IN and OUT into a single array aligned by timestamp
    const chartData = useMemo(() => {
        const merged: Record<number, { time: number; in: number; out: number }> = {};

        series.in.forEach(pt => {
            merged[pt.timestamp] = { time: pt.timestamp, in: pt.value, out: 0 };
        });

        series.out.forEach(pt => {
            if (merged[pt.timestamp]) {
                merged[pt.timestamp].out = pt.value;
            } else {
                merged[pt.timestamp] = { time: pt.timestamp, in: 0, out: pt.value };
            }
        });

        // Convert to array and sort
        const arr = Object.values(merged).sort((a, b) => a.time - b.time);

        // Convert date to readable string for X-axis
        return arr.map(d => ({
            ...d,
            formattedTime: new Date(d.time).toLocaleString([], {
                month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
            })
        }));
    }, [series]);

    // Calculate totals or max for summary
    const maxIn = Math.max(...chartData.map(d => d.in), 0);
    const maxOut = Math.max(...chartData.map(d => d.out), 0);

    const xAxisLabels = chartData.map(d => d.formattedTime);
    const lineSeries = [
        { name: "Download (RX)", data: chartData.map(d => d.in), areaStyle: true, color: "#10b981", smooth: true },
        { name: "Upload (TX)", data: chartData.map(d => d.out), areaStyle: true, color: "#3b82f6", smooth: true }
    ];

    return (
        <div className={`p-5 rounded-xl border border-[rgba(2,6,23,0.5)] bg-[rgba(2,6,23,0.5)]`}>
            <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-semibold text-white">{series.name}</h3>
                <div className="flex items-center gap-4 text-xs">
                    <div className="flex flex-col items-end">
                        <span className="text-emerald-400 font-medium">Max IN</span>
                        <span className="text-[rgba(16,185,129,0.8)]">{formatBytes(maxIn)}/s</span>
                    </div>
                    <div className="w-px h-6 bg-[rgba(2,6,23,0.5)]"></div>
                    <div className="flex flex-col items-start">
                        <span className="text-blue-400 font-medium">Max OUT</span>
                        <span className="text-blue-500/80">{formatBytes(maxOut)}/s</span>
                    </div>
                </div>
            </div>

            <Charts.Line
                xAxis={xAxisLabels}
                data={lineSeries}
                height={250}
                valueFormatter={(val: number) => formatBytes(val) + "/s"}
                showGrid={true}
                showLegend={true}
            />
        </div>
    );
}
