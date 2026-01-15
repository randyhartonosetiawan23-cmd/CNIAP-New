"use client";

/**
 * [ENTERPRISE] RADIUS Statistics Widget
 *
 * Displays aggregated RADIUS metrics for dashboard:
 * - Total users (Cleartext-Password entries)
 * - Active sessions (no acctstoptime)
 * - Total bandwidth today (bytes)
 *
 * [OPTIMIZATION]: Backend cached with Redis (60s TTL)
 */

import { GlassCard } from "@/components/ui/GlassCard";
import { apiFetch } from "@/utils/api";
import { Activity, TrendingUp, Users, Wifi } from "lucide-react";
import { useEffect, useState } from "react";

interface RadiusStats {
    total_users: number;
    active_sessions: number;
    total_bandwidth_today: number;
}

import type { EnterpriseWidgetProps } from "@/types/widget-enterprise";

export default function RadiusStatsWidget(_props: EnterpriseWidgetProps) {
    const [data, setData] = useState<RadiusStats>({
        total_users: 0,
        active_sessions: 0,
        total_bandwidth_today: 0
    });
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const fetchData = async () => {
            try {
                // [OPTIMIZATION] Backend endpoint cached with Redis (60s TTL)
                const res = await apiFetch<RadiusStats>("/radius/stats");
                setData(res);
                setError(null);
            } catch (err) {
                console.error("Failed to fetch RADIUS stats:", err);
                setError("Failed to load stats");
                // Keep previous data on error (graceful degradation)
            } finally {
                setIsLoading(false);
            }
        };

        fetchData();
        const interval = setInterval(fetchData, 60000); // 60s refresh (matches backend cache TTL)
        return () => clearInterval(interval);
    }, []);

    const formatBytes = (bytes: number): string => {
        if (bytes === 0) return "0 B";
        const k = 1024;
        const sizes = ["B", "KB", "MB", "GB", "TB"];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
    };

    if (isLoading) {
        return (
            <GlassCard className="p-6">
                <div className="animate-pulse space-y-4">
                    <div className="h-4 bg-surface-highlight rounded w-1/2"></div>
                    <div className="grid grid-cols-3 gap-4">
                        <div className="h-20 bg-surface-highlight rounded"></div>
                        <div className="h-20 bg-surface-highlight rounded"></div>
                        <div className="h-20 bg-surface-highlight rounded"></div>
                    </div>
                </div>
            </GlassCard>
        );
    }

    return (
        <GlassCard className="p-6">
            <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-foreground">RADIUS Statistics</h3>
                {error && (
                    <span className="text-xs text-destructive">{error}</span>
                )}
            </div>

            <div className="grid grid-cols-3 gap-4">
                {/* Total Users */}
                <div className="flex flex-col items-center p-4 rounded-xl bg-primary/10">
                    <Users className="w-6 h-6 text-primary mb-2" />
                    <div className="text-2xl font-bold text-foreground">
                        {data.total_users.toLocaleString()}
                    </div>
                    <div className="text-xs text-foreground-muted mt-1">
                        Total Users
                    </div>
                </div>

                {/* Active Sessions */}
                <div className="flex flex-col items-center p-4 rounded-xl bg-success/10">
                    <Wifi className="w-6 h-6 text-success mb-2" />
                    <div className="text-2xl font-bold text-foreground">
                        {data.active_sessions.toLocaleString()}
                    </div>
                    <div className="text-xs text-foreground-muted mt-1">
                        Active Now
                    </div>
                </div>

                {/* Bandwidth Today */}
                <div className="flex flex-col items-center p-4 rounded-xl bg-accent/10">
                    <Activity className="w-6 h-6 text-accent mb-2" />
                    <div className="text-2xl font-bold text-foreground">
                        {formatBytes(data.total_bandwidth_today)}
                    </div>
                    <div className="text-xs text-foreground-muted mt-1">
                        Bandwidth Today
                    </div>
                </div>
            </div>

            {/* Footer Info */}
            <div className="mt-4 pt-4 border-t border-border/50">
                <div className="flex items-center justify-between text-xs text-foreground-muted">
                    <div className="flex items-center gap-1">
                        <TrendingUp className="w-3 h-3" />
                        <span>Redis Cached (60s TTL)</span>
                    </div>
                    <div>
                        Updated: {new Date().toLocaleTimeString()}
                    </div>
                </div>
            </div>
        </GlassCard>
    );
}
