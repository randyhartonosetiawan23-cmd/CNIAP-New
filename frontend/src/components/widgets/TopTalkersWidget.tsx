"use client";

import { GlassCard } from "@/components/ui/GlassCard";
import analyticsApi, { type TopTalker } from "@/services/analyticsApi";
import { ArrowUp, Trophy } from "lucide-react";
import { useEffect, useState } from "react";

interface TopTalkersWidgetProps {
    hours?: number;
    limit?: number;
}

export function TopTalkersWidget({ hours = 24, limit = 10 }: TopTalkersWidgetProps) {
    const [talkers, setTalkers] = useState<TopTalker[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const loadTalkers = async () => {
            try {
                const endTime = new Date();
                const startTime = new Date(endTime.getTime() - hours * 60 * 60 * 1000);

                const data = await analyticsApi.getTopTalkers({
                    start_time: startTime.toISOString(),
                    end_time: endTime.toISOString(),
                    limit,
                });
                setTalkers(data);
                setError(null);
            } catch (err) {
                console.error("Failed to load top talkers:", err);
                setError("Failed to load data");
            } finally {
                setLoading(false);
            }
        };

        loadTalkers();
        // Refresh every 2 minutes
        const interval = setInterval(loadTalkers, 2 * 60 * 1000);
        return () => clearInterval(interval);
    }, [hours, limit]);

    if (loading) {
        return (
            <GlassCard className="p-6">
                <div className="flex items-center gap-2 mb-4">
                    <Trophy className="w-5 h-5 text-yellow-400" />
                    <h3 className="text-lg font-bold text-white">Top {limit} Talkers</h3>
                    <span className="ml-auto text-xs text-gray-500">Last {hours}h</span>
                </div>
                <div className="space-y-2 animate-pulse">
                    {[1, 2, 3, 4, 5].map((i) => (
                        <div key={i} className="h-16 bg-white/5 rounded" />
                    ))}
                </div>
            </GlassCard>
        );
    }

    if (error || talkers.length === 0) {
        return (
            <GlassCard className="p-6">
                <div className="flex items-center gap-2 mb-4">
                    <Trophy className="w-5 h-5 text-yellow-400" />
                    <h3 className="text-lg font-bold text-white">Top {limit} Talkers</h3>
                    <span className="ml-auto text-xs text-gray-500">Last {hours}h</span>
                </div>
                <div className="text-center py-8 text-gray-400">
                    {error || "No data available"}
                </div>
            </GlassCard>
        );
    }

    const maxBytes = talkers[0]?.total_bytes || 1;

    return (
        <GlassCard className="p-6">
            <div className="flex items-center gap-2 mb-4">
                <Trophy className="w-5 h-5 text-yellow-400" />
                <h3 className="text-lg font-bold text-white">Top {limit} Talkers</h3>
                <span className="ml-auto text-xs text-gray-500">Last {hours}h</span>
            </div>

            <div className="space-y-3">
                {talkers.map((talker) => {
                    const percentage = (talker.total_bytes / maxBytes) * 100;
                    const isTopThree = talker.rank <= 3;

                    return (
                        <div
                            key={talker.username}
                            className="group hover:bg-white/5 p-3 rounded-lg transition-colors"
                        >
                            <div className="flex items-center gap-3 mb-2">
                                {/* Rank Badge */}
                                <div
                                    className={`
                                        flex items-center justify-center w-8 h-8 rounded-full font-bold text-sm
                                        ${isTopThree ? 'bg-linear-to-br from-yellow-400 to-yellow-600 text-gray-900' : 'bg-white/10 text-gray-400'}
                                    `}
                                >
                                    {talker.rank}
                                </div>

                                {/* Username */}
                                <div className="flex-1 min-w-0">
                                    <p className="text-white font-medium truncate">
                                        {talker.username}
                                    </p>
                                    <p className="text-xs text-gray-400">
                                        {analyticsApi.formatBytes(talker.total_bytes)}
                                    </p>
                                </div>

                                {/* Trend Icon for Top 3 */}
                                {isTopThree && (
                                    <ArrowUp className="w-4 h-4 text-emerald-400 shrink-0" />
                                )}
                            </div>

                            {/* Progress Bar */}
                            <div className="w-full h-2 bg-white/5 rounded-full overflow-hidden">
                                <div
                                    className={`
                                        h-full rounded-full transition-all duration-500
                                        ${isTopThree ? 'bg-linear-to-r from-yellow-400 to-yellow-600' : 'bg-linear-to-r from-blue-500 to-cyan-500'}
                                    `}
                                    style={{ width: `${percentage}%` }}
                                />
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Total Bandwidth Summary */}
            <div className="mt-4 pt-4 border-t border-white/10">
                <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-400">Total Bandwidth</span>
                    <span className="text-white font-bold">
                        {analyticsApi.formatBytes(
                            talkers.reduce((sum, t) => sum + t.total_bytes, 0)
                        )}
                    </span>
                </div>
            </div>
        </GlassCard>
    );
}
