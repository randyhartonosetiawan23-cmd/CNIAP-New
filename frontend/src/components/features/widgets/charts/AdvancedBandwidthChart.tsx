"use client";

import { useMemo } from "react";
import {
    AreaChart,
    Area,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
    Legend
} from "recharts";
import { formatBytes } from "@/utils/format";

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

    return (
        <div className={`p-5 rounded-xl border border-slate-700/50 bg-slate-900/50`}>
            <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-semibold text-white">{series.name}</h3>
                <div className="flex items-center gap-4 text-xs">
                    <div className="flex flex-col items-end">
                        <span className="text-emerald-400 font-medium">Max IN</span>
                        <span className="text-emerald-500/80">{formatBytes(maxIn)}/s</span>
                    </div>
                    <div className="w-px h-6 bg-slate-700/50"></div>
                    <div className="flex flex-col items-start">
                        <span className="text-blue-400 font-medium">Max OUT</span>
                        <span className="text-blue-500/80">{formatBytes(maxOut)}/s</span>
                    </div>
                </div>
            </div>

            <div className="h-[250px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartData} margin={{ top: 5, right: 0, left: -20, bottom: 5 }}>
                        <defs>
                            <linearGradient id={`inGrad-${series.name}`} x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                                <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                            </linearGradient>
                            <linearGradient id={`outGrad-${series.name}`} x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                                <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                            </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.4} vertical={false} />
                        <XAxis
                            dataKey="formattedTime"
                            stroke="#64748b"
                            fontSize={11}
                            tickLine={false}
                            axisLine={false}
                            minTickGap={30}
                        />
                        <YAxis
                            tickFormatter={(val) => formatBytes(val) + "/s"}
                            stroke="#64748b"
                            fontSize={11}
                            tickLine={false}
                            axisLine={false}
                        />
                        <Tooltip
                            contentStyle={{
                                backgroundColor: '#1e293b',
                                border: '1px solid #334155',
                                borderRadius: '8px',
                                color: '#f8fafc'
                            }}
                            itemStyle={{ fontSize: '12px' }}
                            labelStyle={{ color: '#94a3b8', marginBottom: '4px', fontSize: '12px' }}
                            formatter={(value: number | string | undefined) => [formatBytes(Number(value || 0)) + "/s"]}
                        />
                        <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                        <Area
                            type="monotone"
                            dataKey="in"
                            name="Download (RX)"
                            stroke="#10b981"
                            strokeWidth={2}
                            fillOpacity={1}
                            fill={`url(#inGrad-${series.name})`}
                            activeDot={{ r: 4, fill: '#10b981', stroke: '#fff' }}
                        />
                        <Area
                            type="monotone"
                            dataKey="out"
                            name="Upload (TX)"
                            stroke="#3b82f6"
                            strokeWidth={2}
                            fillOpacity={1}
                            fill={`url(#outGrad-${series.name})`}
                            activeDot={{ r: 4, fill: '#3b82f6', stroke: '#fff' }}
                        />
                    </AreaChart>
                </ResponsiveContainer>
            </div>
        </div>
    );
}
