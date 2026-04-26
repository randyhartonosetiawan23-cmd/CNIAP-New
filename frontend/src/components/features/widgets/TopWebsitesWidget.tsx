'use client';

/**
 * Top Websites Widget - CNIAP v2
 * 
 * Shows most accessed websites/domains
 * Refactored to use BaseWidget.
 */

import React, { useMemo } from 'react';
import { BaseWidget } from '@/components/widgets/base/BaseWidget';
import { useWidgetData } from '@/hooks/useWidgetData';
import { apiFetch } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { ExternalLink } from 'lucide-react';
import type { BaseWidgetProps } from '@/types/widget-base';

interface TopWebsite {
    rank: number;
    domain: string;
    category: string;
    requests: number;
    bandwidth: number;
    uniqueUsers: number;
}

interface TopWebsitesWidgetProps extends Partial<BaseWidgetProps> {
    className?: string;
    maxItems?: number;
    title?: string;
}

function formatBytes(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

function formatNumber(num: number): string {
    if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
    if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
    return num.toString();
}

const categoryColors: Record<string, string> = {
    education: 'text-emerald-400 bg-[rgba(16,185,129,0.1)]',
    video: 'text-rose-400 bg-[rgba(244,63,94,0.1)]',
    social: 'text-blue-400 bg-blue-500/10',
    search: 'text-amber-400 bg-amber-500/10',
    cloud: 'text-indigo-400 bg-[rgba(79,70,229,0.1)]',
    other: 'text-zinc-400 bg-zinc-500/10',
};

export function TopWebsitesWidget(props: TopWebsitesWidgetProps) {
    const { className, maxItems = 5, title = 'Top Websites', ...baseProps } = props;

    const { data: websites, state, refresh } = useWidgetData<TopWebsite[]>({
        queryKey: ['top-websites', String(maxItems)],
        refreshInterval: 120, // 2 minutes
        fetchFn: async () => {
            const data = await apiFetch<{ top_websites: TopWebsite[] }>('/analytics/top-websites');
            return data.top_websites?.slice(0, maxItems) || [];
        }
    });

    const derivedState = useMemo(() => {
        if (state.status === 'idle' && (!websites || websites.length === 0)) {
            return { ...state, status: 'empty' as const, error: undefined };
        }
        return state;
    }, [state, websites]);

    return (
        <BaseWidget
            id="top-websites"
            title={title}
            {...baseProps}
            className={className}
            state={derivedState}
            onRefresh={refresh}
            config={{
                ...baseProps.config,
                category: 'analytics',
                colorScheme: 'indigo'
            }}
        >
            <div className="space-y-2">
                {websites?.map((site) => (
                    <div key={site.rank} className="px-3 py-2 rounded-lg bg-surface-1/40 border border-[rgba(255,255,255,0.05)] flex items-center gap-3 transition-colors hover:bg-[rgba(255,255,255,0.05)] group">
                        <div className="w-6 h-6 rounded-full bg-[rgba(79,70,229,0.1)] flex items-center justify-center text-xs font-bold text-indigo-400 border border-[rgba(79,70,229,0.2)] group-hover:border-[rgba(79,70,229,0.4)] transition-colors">
                            {site.rank}
                        </div>
                        <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1">
                                <p className="text-xs text-foreground truncate font-medium group-hover:text-indigo-300 transition-colors">{site.domain}</p>
                                <ExternalLink className="w-3 h-3 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                            </div>
                            <div className="flex items-center gap-2 mt-0.5">
                                <span className={cn("text-[9px] px-1.5 py-0.5 rounded font-medium", categoryColors[site.category] || categoryColors.other)}>
                                    {site.category}
                                </span>
                                <span className="text-[10px] text-muted-foreground">{site.uniqueUsers} users</span>
                            </div>
                        </div>
                        <div className="text-right">
                            <p className="text-xs text-foreground font-mono">{formatBytes(site.bandwidth)}</p>
                            <p className="text-[10px] text-muted-foreground">{formatNumber(site.requests)} req</p>
                        </div>
                    </div>
                ))}
            </div>
        </BaseWidget>
    );
}

export default TopWebsitesWidget;
