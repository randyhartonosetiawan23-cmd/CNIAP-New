"use client";

import { GlassCard } from "@/components/ui/GlassCard";
import { useEffect, useState } from "react";
import { TrendingUp, TrendingDown } from "lucide-react";
import { apiFetch } from "@/utils/api";

interface ForecastMetric {
    metric_name: string;
    current_value: number;
    predicted_value: number;
    peak_value?: number;
    average_value?: number;
    trend_percentage: number;
    is_growth: boolean;
}

export function TrendForecastWidget({ className = "" }: { className?: string }) {
    const [metrics, setMetrics] = useState<ForecastMetric[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchForecast = async () => {
            try {
                const response = await apiFetch<ForecastMetric[]>("/api/v1/ai/forecast/growth");
                setMetrics(response);
            } catch (err) {
                console.error(err);
            } finally {
                setLoading(false);
            }
        };
        fetchForecast();
    }, []);

    const formatValue = (name: string, val: number) => {
        if (name.includes("Bandwidth")) return `${val} Gbps`;
        if (name.includes("Storage")) return `${val} TB`;
        if (name.includes("Users")) return val.toLocaleString();
        return val;
    };

    return (
        <GlassCard className={`p-5 ${className}`}>
            <div className="flex items-center gap-2 mb-6">
                <div className="p-2 bg-indigo-500/20 rounded-lg">
                    <TrendingUp className="w-5 h-5 text-indigo-400" />
                </div>
                <div>
                    <h3 className="text-lg font-bold text-white">Future Trends (AI)</h3>
                    <div className="text-xs text-gray-400 mt-1">Historical patterns &amp; deviations</div>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {loading ? (
                    Array.from({ length: 4 }).map((_, i) => (
                        <div key={i} className="h-24 bg-white/5 rounded-xl animate-pulse" />
                    ))
                ) : (
                    metrics.map((m) => (
                        <div key={m.metric_name} className="p-4 rounded-xl bg-white/5 border border-white/5 hover:bg-white/10 transition-colors">
                            <p className="text-xs text-gray-400 mb-1">{m.metric_name}</p>
                            <div className="flex items-baseline gap-2 mb-2">
                                <span className="text-xl font-bold text-white">{formatValue(m.metric_name, m.current_value)}</span>
                                <span className="text-xs text-gray-500">→ {formatValue(m.metric_name, m.predicted_value)}</span>
                            </div>

                            {m.peak_value && m.average_value && (
                                <div className="flex justify-between text-[10px] text-gray-400 mb-2 bg-black/20 p-1.5 rounded">
                                    <span>Avg: <span className="text-gray-300">{formatValue(m.metric_name, m.average_value)}</span></span>
                                    <span>Peak: <span className="text-amber-400">{formatValue(m.metric_name, m.peak_value)}</span></span>
                                </div>
                            )}

                            <div className={`mt-2 flex items-center gap-1 text-xs font-medium ${m.is_growth ? (m.trend_percentage > 0 ? 'text-emerald-400' : 'text-amber-400') : 'text-gray-400'
                                }`}>
                                {m.trend_percentage > 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                                {Math.abs(m.trend_percentage)}% {m.trend_percentage > 0 ? 'Growth' : 'Decline'}
                            </div>
                        </div>
                    ))
                )}
            </div>
        </GlassCard>
    );
}

export default TrendForecastWidget;
