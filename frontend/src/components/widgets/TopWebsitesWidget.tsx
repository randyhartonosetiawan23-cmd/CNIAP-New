"use client";

import { GlassCard } from "@/components/ui/GlassCard";
import { useEffect, useState } from "react";
import { Globe, Users, Database } from "lucide-react";
import { apiFetch } from "@/utils/api";

interface TopDomain {
    domain: string;
    category: string;
    hits: number;
    bytes: number;
    users_count: number;
}

interface TopWebsitesWidgetProps {
    title?: string;
    description?: string;
    limit?: number;
    className?: string;
}

export function TopWebsitesWidget({
    title = "Top Visited Websites",
    description = "Most accessed domains in the last 24h",
    limit = 5,
    className = "",
}: TopWebsitesWidgetProps) {
    const [domains, setDomains] = useState<TopDomain[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchDomains = async () => {
            try {
                const response = await apiFetch<{ top_domains: TopDomain[] }>("/traffic/summary");
                if (response?.top_domains) {
                    setDomains(response.top_domains.slice(0, limit));
                }
            } catch (error) {
                console.error("Failed to fetch top domains:", error);
            } finally {
                setLoading(false);
            }
        };

        fetchDomains();
    }, [limit]);

    const formatBytes = (bytes: number) => {
        if (bytes === 0) return "0 B";
        const k = 1024;
        const form = ["B", "KB", "MB", "GB", "TB"];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + form[i];
    };

    return (
        <GlassCard className={`p-6 ${className}`}>
            <div className="flex items-center gap-2 mb-6">
                <div className="p-2 bg-indigo-500/20 rounded-lg">
                    <Globe className="w-5 h-5 text-indigo-400" />
                </div>
                <div>
                    <h3 className="text-lg font-bold text-white">{title}</h3>
                    <p className="text-xs text-gray-400">{description}</p>
                </div>
            </div>

            <div className="space-y-4">
                {loading ? (
                    Array.from({ length: 3 }).map((_, i) => (
                        <div key={i} className="h-12 bg-white/5 rounded-xl animate-pulse" />
                    ))
                ) : domains.length === 0 ? (
                    <div className="text-center py-8">
                        <Globe className="w-8 h-8 text-white/20 mx-auto mb-2" />
                        <p className="text-sm text-white/40">No data available yet</p>
                        <p className="text-xs text-white/30 mt-1">DNS logs will appear after aggregation</p>
                    </div>
                ) : (
                    domains.map((item, index) => (
                        <div
                            key={item.domain}
                            className="group flex items-center justify-between p-3 rounded-xl bg-white/5 hover:bg-white/10 transition-colors border border-white/5 hover:border-indigo-500/30"
                        >
                            <div className="flex items-center gap-4">
                                <span className={`flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold ${index === 0 ? "bg-amber-500/20 text-amber-400" :
                                    index === 1 ? "bg-gray-400/20 text-gray-300" :
                                        index === 2 ? "bg-orange-700/20 text-orange-400" :
                                            "bg-white/5 text-gray-400"
                                    }`}>
                                    {index + 1}
                                </span>
                                <div>
                                    <p className="text-sm font-semibold text-white">{item.domain}</p>
                                    <span className="text-[10px] uppercase tracking-wider text-indigo-400 bg-indigo-500/10 px-1.5 py-0.5 rounded">
                                        {item.category}
                                    </span>
                                </div>
                            </div>

                            <div className="flex items-center gap-6 text-right">
                                <div className="hidden sm:block">
                                    <p className="text-xs text-gray-400 flex items-center gap-1 justify-end">
                                        <Users className="w-3 h-3" /> {item.users_count}
                                    </p>
                                    <p className="text-[10px] text-gray-500">Unique Users</p>
                                </div>
                                <div className="min-w-[60px]">
                                    <p className="text-xs font-mono text-gray-300 flex items-center gap-1 justify-end">
                                        <Database className="w-3 h-3" /> {formatBytes(item.bytes)}
                                    </p>
                                    <p className="text-[10px] text-gray-500">{item.hits.toLocaleString()} hits</p>
                                </div>
                            </div>
                        </div>
                    ))
                )}
            </div>
        </GlassCard>
    );
}

export default TopWebsitesWidget;
