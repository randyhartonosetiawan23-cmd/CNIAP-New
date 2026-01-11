"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { WidgetDefinition, DashboardLayoutItem } from "@/types/widget";
import { useWidgetData } from "@/hooks/useWidgetData";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from "recharts";

interface ChartWidgetProps {
    definition: WidgetDefinition;
    instance: DashboardLayoutItem;
}

export default function ChartWidget({ definition, instance }: ChartWidgetProps) {
    const { title } = definition;
    const { data, loading, error } = useWidgetData(definition);

    // Expecting data to be an array of { timestamp, value }
    const chartData = Array.isArray(data) ? data : [];

    return (
        <Card className="h-full flex flex-col border-white/10 bg-black/40 backdrop-blur-xl shadow-xl">
            <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground tracking-wide uppercase">
                    {instance.title_override || title}
                </CardTitle>
            </CardHeader>
            <CardContent className="flex-1 min-h-[100px] p-0 relative">
                {loading ? (
                    <div className="absolute inset-0 p-4 space-y-2">
                        <Skeleton className="h-[80%] w-full rounded-lg bg-white/5" />
                        <div className="flex justify-between">
                            <Skeleton className="h-3 w-12 bg-white/5" />
                            <Skeleton className="h-3 w-12 bg-white/5" />
                        </div>
                    </div>
                ) : error ? (
                    <div className="flex items-center justify-center h-full text-xs text-red-400 bg-red-500/5 m-4 rounded-lg border border-red-500/10">
                        Failed to load data
                    </div>
                ) : (
                    <div className="h-full w-full pb-2 pr-2">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={chartData}>
                                <defs>
                                    <linearGradient id={`grad-${definition.id}`} x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3} />
                                        <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                                <XAxis
                                    dataKey="time"
                                    tick={{ fontSize: 10, fill: '#666' }}
                                    axisLine={false}
                                    tickLine={false}
                                    minTickGap={30}
                                />
                                <YAxis hide domain={['auto', 'auto']} />
                                <Tooltip
                                    content={({ active, payload, label }) => {
                                        if (active && payload && payload.length) {
                                            const unit = payload[0].payload.original_unit || '';
                                            return (
                                                <div className="rounded-lg border border-white/10 bg-black/80 backdrop-blur-lg px-3 py-2 shadow-xl">
                                                    <p className="text-[10px] uppercase text-muted-foreground mb-1">{label}</p>
                                                    <p className="text-lg font-bold text-white tabular-nums">
                                                        {Number(payload[0].value).toLocaleString()} <span className="text-xs font-normal text-muted-foreground">{unit}</span>
                                                    </p>
                                                </div>
                                            );
                                        }
                                        return null;
                                    }}
                                />
                                <Area
                                    type="monotone"
                                    dataKey="value"
                                    stroke="hsl(var(--primary))"
                                    strokeWidth={2}
                                    fillOpacity={1}
                                    fill={`url(#grad-${definition.id})`}
                                    isAnimationActive={true}
                                />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
