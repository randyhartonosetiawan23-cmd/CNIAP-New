'use client';

/**
 * Top Talkers Widget - CNIAP v2
 * 
 * Shows top bandwidth consumers using standardized BaseWidget
 */

import React, { useMemo } from 'react';
import { BaseWidget } from '@/components/widgets/base/BaseWidget';
import { useWidgetData } from '@/hooks/useWidgetData';
import { apiFetch } from '@/lib/api-client';
import { Users, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import type { BaseWidgetProps } from '@/types/widget-base';

interface TopTalker {
    rank: number;
    ip: string;
    hostname: string;
    bytesIn: number;
    bytesOut: number;
    totalBytes: number;
    flows: number;
}

// Combine legacy props with BaseWidgetProps
interface TopTalkersWidgetProps extends Partial<BaseWidgetProps> {
    className?: string;
    maxItems?: number;
    hours?: number;
    limit?: number;
}

function formatBytes(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

export function TopTalkersWidget(props: TopTalkersWidgetProps) {
    const { className, maxItems = 5, ...baseProps } = props;

    // Use standard hook for data fetching
    const { data: talkers, state, refresh } = useWidgetData<TopTalker[]>({
        queryKey: ['top-talkers', String(maxItems)],
        refreshInterval: 60,
        fetchFn: async () => {
            const data = await apiFetch<{ top_talkers: TopTalker[] }>('/traffic/top-talkers');
            return data.top_talkers?.slice(0, maxItems) || [];
        }
    });

    // Handle empty state explicitly to leverage BaseWidget's empty handling
    const derivedState = useMemo(() => {
        if (state.status === 'idle' && (!talkers || talkers.length === 0)) {
            return {
                ...state,
                status: 'empty' as const,
                error: undefined // Clear error if explicitly empty
            };
        }
        return state;
    }, [state, talkers]);

    return (
        <BaseWidget
            id="top-talkers"
            title="Top Talkers"
            {...baseProps} // Pass through any base props (like header config)
            className={className}
            state={derivedState}
            onRefresh={refresh}
            config={{
                ...baseProps.config,
                category: 'traffic',
                colorScheme: 'blue'
            }}
            action={
                <div className="flex items-center gap-1 opacity-[0.5] text-[10px] uppercase font-bold tracking-wider">
                    <Users className="w-3 h-3" />
                    <span>Live Analysis</span>
                </div>
            }
        >
            {/* Only render content when idle and data exists - BaseWidget handles other states */}
            <div className="space-y-2">
                {talkers?.map((talker) => (
                    <div key={talker.ip} className="px-3 py-2 rounded-lg bg-surface-1/40 border border-[rgba(255,255,255,0.05)] flex items-center gap-3 group hover:bg-[rgba(255,255,255,0.05)] transition-colors">
                        <div className="w-6 h-6 rounded-full bg-[rgba(6,182,212,0.1)] flex items-center justify-center text-xs font-bold text-primary">
                            {talker.rank}
                        </div>
                        <div className="flex-1 min-w-0">
                            <p className="text-xs text-foreground truncate font-medium group-hover:text-primary transition-colors">{talker.hostname || talker.ip}</p>
                            <p className="text-[10px] text-foreground-muted">{talker.ip}</p>
                        </div>
                        <div className="text-right">
                            <div className="flex items-center gap-1 text-[10px]">
                                <ArrowDownRight className="w-3 h-3 text-success" />
                                <span className="text-foreground-muted">{formatBytes(talker.bytesIn)}</span>
                            </div>
                            <div className="flex items-center gap-1 text-[10px]">
                                <ArrowUpRight className="w-3 h-3 text-info" />
                                <span className="text-foreground-muted">{formatBytes(talker.bytesOut)}</span>
                            </div>
                        </div>
                    </div>
                ))}
            </div>
        </BaseWidget>
    );
}

export default TopTalkersWidget;
