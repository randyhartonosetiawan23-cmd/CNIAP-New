"use client";

import { GlassCard } from "@/components/ui/GlassCard";
import type { WidgetDefinition, DashboardLayoutItem } from "@/types/widget";
import { useWidgetData } from "@/hooks/useWidgetData";
import { Loader2 } from "lucide-react";

interface ListWidgetProps {
    definition: WidgetDefinition;
    instance: DashboardLayoutItem;
}

// List item shape from API
interface ListItem {
    username?: string;
    name?: string;
    total_bytes?: number;
    value?: number;
}

export default function ListWidget({ definition, instance }: ListWidgetProps) {
    const { title } = definition;
    const { data, loading, error } = useWidgetData<ListItem[]>(definition);

    // Expecting data to be a list of objects
    const listData = Array.isArray(data) ? data : [];

    return (
        <GlassCard className="h-full p-0 flex flex-col overflow-hidden">
            <div className="p-4 border-b border-white/5 flex justify-between items-center">
                <h3 className="text-sm font-semibold text-foreground">
                    {instance.title_override || title}
                </h3>
                {loading && <Loader2 className="w-3 h-3 animate-spin text-muted-foreground" />}
            </div>

            <div className="flex-1 p-0 overflow-y-auto custom-scrollbar">
                {error ? (
                    <div className="p-4 text-xs text-red-500">Error loading list.</div>
                ) : (
                    <table className="w-full text-xs text-left">
                        <thead className="text-muted-foreground bg-white/5 sticky top-0">
                            <tr>
                                <th className="py-2 px-4 font-medium">User</th>
                                <th className="py-2 px-4 font-medium text-right">Bytes</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                            {listData.map((item: ListItem, idx: number) => (
                                <tr key={idx} className="hover:bg-white/5 transition-colors">
                                    <td className="py-2 px-4 font-medium truncate max-w-[120px]" title={item.username || item.name}>
                                        {item.username || item.name || "Unknown"}
                                    </td>
                                    <td className="py-2 px-4 text-right text-muted-foreground font-mono">
                                        {formatBytes(item.total_bytes || item.value || 0)}
                                    </td>
                                </tr>
                            ))}
                            {!loading && listData.length === 0 && (
                                <tr><td colSpan={2} className="py-8 text-center text-muted-foreground">No data available</td></tr>
                            )}
                        </tbody>
                    </table>
                )}
            </div>
        </GlassCard>
    );
}

function formatBytes(bytes: number, decimals = 2) {
    if (!+bytes) return '0 B';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
}
