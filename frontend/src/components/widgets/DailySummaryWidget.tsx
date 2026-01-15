"use client";

import { GlassCard } from "@/components/ui/GlassCard";
import analyticsApi, { type DailySummary } from "@/services/analyticsApi";
import { Clock, Database, TrendingUp, Users } from "lucide-react";
import { useEffect, useState } from "react";

export function DailySummaryWidget() {
    const [summary, setSummary] = useState<DailySummary | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const loadSummary = async () => {
            try {
                const data = await analyticsApi.getDailySummary();
                setSummary(data);
                setError(null);
            } catch (err) {
                console.error("Failed to load daily summary:", err);
                setError("Failed to load data");
            } finally {
                setLoading(false);
            }
        };

        loadSummary();
        // Refresh every 5 minutes
        const interval = setInterval(loadSummary, 5 * 60 * 1000);
        return () => clearInterval(interval);
    }, []);

    if (loading) {
        return (
            <GlassCard className="p-6">
                <div className="flex items-center gap-2 mb-4">
                    <TrendingUp className="w-5 h-5 text-blue-400" />
                    <h3 className="text-lg font-bold text-white">Daily Summary</h3>
                </div>
                <div className="space-y-3 animate-pulse">
                    {[1, 2, 3, 4].map((i) => (
                        <div key={i} className="h-12 bg-white/5 rounded" />
                    ))}
                </div>
            </GlassCard>
        );
    }

    if (error || !summary) {
        return (
            <GlassCard className="p-6">
                <div className="flex items-center gap-2 mb-4">
                    <TrendingUp className="w-5 h-5 text-blue-400" />
                    <h3 className="text-lg font-bold text-white">Daily Summary</h3>
                </div>
                <div className="text-center py-8 text-gray-400">
                    {error || "No data available"}
                </div>
            </GlassCard>
        );
    }

    return (
        <GlassCard className="p-6">
            <div className="flex items-center gap-2 mb-4">
                <TrendingUp className="w-5 h-5 text-blue-400" />
                <h3 className="text-lg font-bold text-white">Daily Summary</h3>
                <span className="ml-auto text-xs text-gray-500">{summary.date}</span>
            </div>

            <div className="space-y-4">
                {/* Total Sessions */}
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="p-2 rounded-lg bg-indigo-500/20">
                            <Database className="w-4 h-4 text-indigo-400" />
                        </div>
                        <span className="text-gray-300">Total Sessions</span>
                    </div>
                    <span className="text-lg font-bold text-white">
                        {summary.total_sessions.toLocaleString()}
                    </span>
                </div>

                {/* Unique Users */}
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="p-2 rounded-lg bg-cyan-500/20">
                            <Users className="w-4 h-4 text-cyan-400" />
                        </div>
                        <span className="text-gray-300">Unique Users</span>
                    </div>
                    <span className="text-lg font-bold text-white">
                        {summary.unique_users.toLocaleString()}
                    </span>
                </div>

                {/* Total Bandwidth */}
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="p-2 rounded-lg bg-emerald-500/20">
                            <TrendingUp className="w-4 h-4 text-emerald-400" />
                        </div>
                        <span className="text-gray-300">Total Bandwidth</span>
                    </div>
                    <span className="text-lg font-bold text-white">
                        {analyticsApi.formatBytes(summary.total_bandwidth_bytes)}
                    </span>
                </div>

                {/* Avg Session Time */}
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="p-2 rounded-lg bg-amber-500/20">
                            <Clock className="w-4 h-4 text-amber-400" />
                        </div>
                        <span className="text-gray-300">Avg Session Time</span>
                    </div>
                    <span className="text-lg font-bold text-white">
                        {analyticsApi.formatDuration(summary.avg_session_time_seconds)}
                    </span>
                </div>

                {/* Peak Hour */}
                {summary.peak_hour !== null && (
                    <div className="mt-4 pt-4 border-t border-white/10">
                        <div className="text-center">
                            <p className="text-sm text-gray-400">Peak Hour</p>
                            <p className="text-2xl font-bold text-white mt-1">
                                {String(summary.peak_hour).padStart(2, '0')}:00
                            </p>
                            <p className="text-xs text-gray-500 mt-1">
                                {summary.peak_sessions} sessions
                            </p>
                        </div>
                    </div>
                )}
            </div>
        </GlassCard>
    );
}
