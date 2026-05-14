'use client';

import React from 'react';
import { BaseWidget } from '@/components/widgets/base/BaseWidget';
import { useWidgetData } from '@/hooks/useWidgetData';
import { apiFetch } from '@/lib/api-client';
import { Button } from '@/components/ui/Button';
import exportService from '@/services/export-api';
import { FileText, Download, Users, Activity } from 'lucide-react';
import type { BaseWidgetProps } from '@/types/widget-base';

interface AnalyticsSummary {
    total_upload_bytes: number;
    total_download_bytes: number;
    total_traffic_bytes: number;
    total_sessions: number;
    unique_users: number;
    avg_bandwidth_per_user: number;
    start: string;
    end: string;
}

interface AnalyticsReportWidgetProps extends Partial<BaseWidgetProps> {
    dateRange: { from: Date; to: Date };
}

function formatBytes(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

/**
 * [NEW] Analytics Report Widget
 * Shows a high-density summary of network usage for a specific period
 * and provides export options.
 */
export function AnalyticsReportWidget({ dateRange, ...baseProps }: AnalyticsReportWidgetProps) {
    const { data, state, refresh } = useWidgetData<AnalyticsSummary>({
        queryKey: ['analytics-summary', dateRange.from.toISOString(), dateRange.to.toISOString()],
        fetchFn: async () => {
            const res = await apiFetch<{ status: string, data: AnalyticsSummary }>(
                `/analytics/summary?start_time=${dateRange.from.toISOString()}&end_time=${dateRange.to.toISOString()}`
            );
            return res.data;
        }
    });

    const handleExport = async (format: 'pdf' | 'csv') => {
        try {
            await exportService.generateAnalyticsReport({
                type: 'usage',
                format: format,
                start: dateRange.from,
                end: dateRange.to
            });
        } catch (error) {
            console.error('Export failed:', error);
        }
    };

    return (
        <BaseWidget
            id="analytics-report"
            title="Analysis Summary"
            state={state}
            onRefresh={refresh}
            {...baseProps}
            config={{
                category: 'analytics',
                colorScheme: 'neutral'
            }}
        >
            {data && (
                <div className="flex flex-col h-full space-y-4">
                    {/* Primary Stats Grid */}
                    <div className="grid grid-cols-2 gap-3">
                        <div className="p-3 bg-zinc-900/50 border border-zinc-800/50 rounded-none group hover:border-zinc-500 transition-all">
                            <div className="flex items-center gap-2 mb-1 opacity-60">
                                <Activity className="w-3 h-3 text-indigo-400" />
                                <span className="text-[9px] font-black uppercase tracking-widest">Total Traffic</span>
                            </div>
                            <p className="text-xl font-bold tracking-tight text-zinc-100">{formatBytes(data.total_traffic_bytes)}</p>
                        </div>
                        <div className="p-3 bg-zinc-900/50 border border-zinc-800/50 rounded-none group hover:border-zinc-500 transition-all">
                            <div className="flex items-center gap-2 mb-1 opacity-60">
                                <Users className="w-3 h-3 text-cyan-400" />
                                <span className="text-[9px] font-black uppercase tracking-widest">Unique Users</span>
                            </div>
                            <p className="text-xl font-bold tracking-tight text-zinc-100">{data.unique_users.toLocaleString()}</p>
                        </div>
                    </div>

                    {/* Secondary Details */}
                    <div className="space-y-2 py-2 border-y border-zinc-800/30">
                        <div className="flex justify-between items-center text-[10px]">
                            <span className="text-zinc-500 font-bold uppercase tracking-wider">Total Sessions</span>
                            <span className="text-zinc-300 font-mono">{data.total_sessions.toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between items-center text-[10px]">
                            <span className="text-zinc-500 font-bold uppercase tracking-wider">Avg Consumption</span>
                            <span className="text-zinc-300 font-mono">{formatBytes(data.avg_bandwidth_per_user)} / user</span>
                        </div>
                        <div className="flex justify-between items-center text-[10px]">
                            <span className="text-zinc-500 font-bold uppercase tracking-wider">Upload / Download</span>
                            <span className="text-zinc-400 font-mono">{formatBytes(data.total_upload_bytes)} / {formatBytes(data.total_download_bytes)}</span>
                        </div>
                    </div>

                    {/* Export Actions */}
                    <div className="pt-2 flex gap-2">
                        <Button 
                            variant="secondary" 
                            size="sm" 
                            className="flex-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border-none rounded-none text-[10px] font-black uppercase tracking-widest"
                            onClick={() => handleExport('pdf')}
                        >
                            <FileText className="w-3 h-3 mr-2 text-rose-400" />
                            Export PDF
                        </Button>
                        <Button 
                            variant="secondary" 
                            size="sm" 
                            className="flex-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border-none rounded-none text-[10px] font-black uppercase tracking-widest"
                            onClick={() => handleExport('csv')}
                        >
                            <Download className="w-3 h-3 mr-2 text-emerald-400" />
                            Data CSV
                        </Button>
                    </div>
                </div>
            )}
        </BaseWidget>
    );
}

export default AnalyticsReportWidget;
