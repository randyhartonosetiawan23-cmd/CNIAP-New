'use client';

/**
 * System Automation Widget - CNIAP v2
 * 
 * Displays recent automation tasks and their status
 * Refactored to use BaseWidget.
 */

import React, { useMemo } from 'react';
import { BaseWidget } from '@/components/widgets/base/BaseWidget';
import { useWidgetData } from '@/hooks/useWidgetData';
import { apiFetch } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { CheckCircle, XCircle, Clock, Loader2 } from 'lucide-react';
import type { BaseWidgetProps } from '@/types/widget-base';

interface AutomationTask {
    id: string;
    name: string;
    type: 'backup' | 'config_push' | 'command' | 'playbook';
    status: 'success' | 'failed' | 'running' | 'pending';
    target: string;
    timestamp: string;
    duration?: number;
}

interface SystemAutomationWidgetProps extends Partial<BaseWidgetProps> {
    className?: string;
    maxItems?: number;
}

const statusConfig = {
    success: { icon: CheckCircle, color: 'text-emerald-400', bg: 'bg-[rgba(16,185,129,0.1)]' },
    failed: { icon: XCircle, color: 'text-rose-400', bg: 'bg-[rgba(244,63,94,0.1)]' },
    running: { icon: Loader2, color: 'text-blue-400', bg: 'bg-blue-500/10', animate: true },
    pending: { icon: Clock, color: 'text-slate-400', bg: 'bg-[rgba(2,6,23,0.1)]' },
};

export function SystemAutomationWidget(props: SystemAutomationWidgetProps) {
    const { className, maxItems = 5, ...baseProps } = props;

    const { data: tasks, state, refresh } = useWidgetData<AutomationTask[]>({
        queryKey: ['automation-recent', String(maxItems)],
        refreshInterval: 30,
        fetchFn: async () => {
            const data = await apiFetch<{ tasks: AutomationTask[] }>('/automation/recent');
            return data.tasks?.slice(0, maxItems) || [];
        }
    });

    const derivedState = useMemo(() => {
        if (state.status === 'idle' && (!tasks || tasks.length === 0)) {
            return { ...state, status: 'empty' as const, error: undefined };
        }
        return state;
    }, [state, tasks]);

    return (
        <BaseWidget
            id="system-automation"
            title="System Automation"
            {...baseProps}
            className={className}
            state={derivedState}
            onRefresh={refresh}
            config={{
                ...baseProps.config,
                category: 'system',
                colorScheme: 'neutral'
            }}
        >
            <div className="space-y-2">
                {tasks?.map((task) => {
                    const config = statusConfig[task.status];
                    const Icon = config.icon;
                    const isAnimated = Boolean((config as { animate?: boolean } | undefined)?.animate);
                    return (
                        <div
                            key={task.id}
                            className={cn("px-3 py-2 rounded-lg flex items-center gap-3 transition-colors hover:bg-[rgba(255,255,255,0.05)]", config.bg)}
                        >
                            <Icon className={cn("w-4 h-4 shrink-0", config.color, isAnimated && "animate-spin")} />
                            <div className="flex-1 min-w-0">
                                <p className="text-xs text-foreground font-medium truncate">{task.name}</p>
                                <p className="text-[10px] text-muted-foreground font-mono">{task.target}</p>
                            </div>
                            {task.duration && (
                                <span className="text-[10px] text-muted-foreground font-mono bg-[rgba(0,0,0,0.2)] px-1.5 py-0.5 rounded">
                                    {task.duration}s
                                </span>
                            )}
                        </div>
                    );
                })}
            </div>
        </BaseWidget>
    );
}

export default SystemAutomationWidget;
