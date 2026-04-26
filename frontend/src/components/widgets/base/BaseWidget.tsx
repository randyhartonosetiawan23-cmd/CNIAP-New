/**
 * Base Widget Component - CNIAP v2
 * 
 * The primary container for all dashboard widgets.
 * Combines Card, Header, and Content with a unified API.
 */

import React from 'react';
import { Card } from '@/components/ui/Card';
import { WidgetHeader } from './WidgetHeader';
import { WidgetContent } from './WidgetContent';
import type { BaseWidgetProps, WidgetState } from '@/types/widget-base';
import { cn } from '@/lib/utils';

const COLOR_SCHEMES: Record<string, { primary: string; soft: string; strong: string; ring: string; text: string }> = {
    blue: { primary: '#3b82f6', soft: 'rgba(59,130,246,0.14)', strong: '#1d4ed8', ring: 'rgba(59,130,246,0.35)', text: '#e5edff' },
    green: { primary: '#10b981', soft: 'rgba(16,185,129,0.14)', strong: '#047857', ring: 'rgba(16,185,129,0.35)', text: '#d1fae5' },
    red: { primary: '#ef4444', soft: 'rgba(239,68,68,0.16)', strong: '#b91c1c', ring: 'rgba(239,68,68,0.32)', text: '#fee2e2' },
    amber: { primary: '#f59e0b', soft: 'rgba(245,158,11,0.16)', strong: '#b45309', ring: 'rgba(245,158,11,0.32)', text: '#fef3c7' },
    purple: { primary: '#8b5cf6', soft: 'rgba(139,92,246,0.16)', strong: '#6d28d9', ring: 'rgba(139,92,246,0.32)', text: '#ede9fe' },
    cyan: { primary: '#06b6d4', soft: 'rgba(6,182,212,0.16)', strong: '#0e7490', ring: 'rgba(6,182,212,0.32)', text: '#cffafe' },
    indigo: { primary: '#6366f1', soft: 'rgba(99,102,241,0.16)', strong: '#4338ca', ring: 'rgba(99,102,241,0.32)', text: '#e0e7ff' },
    pink: { primary: '#ec4899', soft: 'rgba(236,72,153,0.16)', strong: '#be185d', ring: 'rgba(236,72,153,0.32)', text: '#fce7f3' },
    neutral: { primary: '#94a3b8', soft: 'rgba(148,163,184,0.14)', strong: '#475569', ring: 'rgba(148,163,184,0.28)', text: '#e2e8f0' },
};

interface BaseWidgetComponentProps extends BaseWidgetProps {
    state: WidgetState;
    children: React.ReactNode;
    onRefresh?: () => void;
    onConfigure?: () => void;
    className?: string;
    contentClassName?: string;
    headerClassName?: string;
    showHeader?: boolean; // Added explicit prop
    action?: React.ReactNode;
    subtitle?: string;
}

export function BaseWidget({
    title,
    config = {},
    state,
    children,
    onRefresh,
    onConfigure,
    className,
    contentClassName,
    headerClassName,
    showHeader: showHeaderProp, // Distinguish from config
    action,
    subtitle,
    context,
}: BaseWidgetComponentProps) {

    const showHeader = showHeaderProp ?? config.showHeader ?? true;
    const height = config.height || 'auto';
    const resolveSchemeKey = (value?: string) => {
        if (!value) return 'blue';
        const aliases: Record<string, keyof typeof COLOR_SCHEMES> = {
            primary: 'blue',
            accent: 'purple',
            success: 'green',
            warning: 'amber',
            danger: 'red',
        };
        return aliases[value] || value;
    };
    const schemeKey = resolveSchemeKey(config.colorScheme);
    const palette = COLOR_SCHEMES[schemeKey] || COLOR_SCHEMES.blue;

    const cardStyle: React.CSSProperties = {
        height,
        borderColor: palette.soft,
        boxShadow: `0 12px 40px -20px ${palette.ring}`,
        ['--widget-accent' as string]: palette.primary,
        ['--widget-accent-strong' as string]: palette.strong,
        ['--widget-accent-soft' as string]: palette.soft,
        ['--widget-accent-ring' as string]: palette.ring,
        ['--widget-accent-text' as string]: palette.text,
    };

    const meta = (() => {
        const items: { label: string; value: string }[] = [];
        if (config.dataSource?.provider) {
            items.push({ label: 'Source', value: config.dataSource.provider.toUpperCase() });
        }
        if (typeof config.refreshInterval === 'number') {
            items.push({ label: 'Refresh', value: `${config.refreshInterval}s` });
        }
        if (context?.timeContext?.preset) {
            items.push({ label: 'Range', value: context.timeContext.preset });
        } else if (context?.timeContext?.range) {
            items.push({ label: 'Range', value: 'CUSTOM' });
        } else if (config.timeRange?.value) {
            items.push({ label: 'Range', value: config.timeRange.value });
        }
        if (context?.scope?.type) {
            items.push({ label: 'Scope', value: context.scope.type.toUpperCase() });
        } else if (config.scope?.type) {
            items.push({ label: 'Scope', value: config.scope.type.toUpperCase() });
        }
        return items.length > 0 ? items : undefined;
    })();

    return (
        <Card className={cn(
            "group relative flex flex-col overflow-hidden border bg-zinc-950/40 backdrop-blur-xl transition-all duration-500 hover:shadow-[0_0_30px_-10px_rgba(0,0,0,0.5)] hover:bg-zinc-900/40",
            className
        )} style={cardStyle}>

            {/* Ambient Background Gradient (Subtle) */}
            <div className="absolute inset-0 bg-gradient-to-br from-[rgba(255,255,255,0.05)] via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-700 pointer-events-none" />
            {/* Accent line — animates when loading */}
            <div className="absolute inset-x-0 top-0 h-[2px] z-10 overflow-hidden" style={{ background: `linear-gradient(90deg, ${palette.primary}, transparent)` }}>
                {state.status === 'loading' && (
                    <div
                        className="absolute inset-y-0 left-0 w-1/3 animate-[shimmer_1.2s_ease-in-out_infinite]"
                        style={{ background: `linear-gradient(90deg, transparent, ${palette.primary}cc, transparent)` }}
                    />
                )}
            </div>

            {showHeader && (
                <WidgetHeader
                    title={config.title || title}
                    description={config.description || config.subtitle || subtitle}
                    status={state.status}
                    lastUpdated={state.lastUpdated}
                    onRefresh={onRefresh}
                    onConfigure={onConfigure}
                    className={cn("border-b bg-[rgba(255,255,255,0.05)]", headerClassName)}
                    style={{ background: `linear-gradient(90deg, ${palette.soft}, transparent)`, borderColor: palette.soft }}
                    action={config.action || action}
                    meta={meta}
                    category={config.category}
                />
            )}

            <WidgetContent
                state={state}
                onRetry={onRefresh}
                className={cn("flex-1 overflow-auto relative z-10 p-4", contentClassName)}
            >
                {children}
            </WidgetContent>

            {config.showFooter && (
                <div className="px-3 py-1.5 border-t border-[rgba(255,255,255,0.05)] bg-[rgba(0,0,0,0.2)] text-[10px] text-muted-foreground uppercase tracking-widest font-bold flex justify-between items-center">
                    <span>CNIAP INTELLIGENCE</span>
                    <span className={cn("w-1.5 h-1.5 rounded-full", state.status === 'idle' ? "bg-emerald-500 shadow-[0_0_5px_rgba(16,185,129,0.5)]" : "bg-zinc-700")} />
                </div>
            )}
        </Card>
    );
}
