"use client";

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { GlassCard } from './GlassCard';

interface ThroughputData {
    timestamp: string;
    download: number;
    upload: number;
}

interface ThroughputWidgetProps {
    data: ThroughputData[];
    title?: string;
}

export const ThroughputWidget = ({ data, title = "Network Throughput" }: ThroughputWidgetProps) => {
    return (
        <GlassCard className="h-full flex flex-col">
            <h3 className="text-lg font-bold mb-4 flex items-center gap-2" style={{ color: "var(--color-foreground)" }}>
                {title}
                <span className="flex h-2 w-2 rounded-full bg-green-500 animate-pulse" />
            </h3>
            <div className="flex-1 w-full min-h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                        data={data}
                        margin={{ top: 10, right: 30, left: 0, bottom: 0 }}
                    >
                        <defs>
                            <linearGradient id="colorDownload" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                                <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                            </linearGradient>
                            <linearGradient id="colorUpload" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                                <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                            </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#ffffff10" vertical={false} />
                        <XAxis
                            dataKey="timestamp"
                            stroke="#ffffff40"
                            fontSize={12}
                            tickLine={false}
                            axisLine={false}
                            minTickGap={30}
                        />
                        <YAxis
                            stroke="#ffffff40"
                            fontSize={12}
                            tickLine={false}
                            axisLine={false}
                            tickFormatter={(value) => `${value} Mbps`}
                        />
                        <Tooltip
                            contentStyle={{
                                backgroundColor: "rgba(10, 10, 15, 0.9)",
                                backdropFilter: "blur(12px)",
                                border: "1px solid rgba(255,255,255,0.1)",
                                borderRadius: "12px",
                                padding: "12px",
                                color: "#fff"
                            }}
                            itemStyle={{ fontSize: "12px", fontWeight: "600" }}
                            formatter={(value) => [`${typeof value === 'number' ? value : 0} Mbps`, undefined]}
                            labelStyle={{ color: "#ffffff60", marginBottom: "8px", fontSize: "11px" }}
                        />
                        <Area
                            type="monotone"
                            dataKey="download"
                            stroke="#10b981"
                            strokeWidth={2}
                            fillOpacity={1}
                            fill="url(#colorDownload)"
                            name="Download"
                            animationDuration={1000}
                        />
                        <Area
                            type="monotone"
                            dataKey="upload"
                            stroke="#3b82f6"
                            strokeWidth={2}
                            fillOpacity={1}
                            fill="url(#colorUpload)"
                            name="Upload"
                            animationDuration={1000}
                        />
                    </AreaChart>
                </ResponsiveContainer>
            </div>
            <div className="flex gap-6 justify-center mt-4">
                <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full bg-emerald-500" />
                    <span className="text-sm text-gray-400">Download</span>
                </div>
                <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full bg-blue-500" />
                    <span className="text-sm text-gray-400">Upload</span>
                </div>
            </div>
        </GlassCard>
    );
};
