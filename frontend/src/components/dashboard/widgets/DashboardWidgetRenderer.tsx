import React from 'react';
import type { WidgetConfig } from '@/context/WidgetContext';
import { useRouter } from 'next/navigation';
import { TrafficTrendChart } from '@/components/dashboard/TrafficTrendChart';
import { AnomalyWidget } from './AnomalyWidget';
import { ActiveProblemsWidget } from './ActiveProblemsWidget';
import { Activity } from 'lucide-react';
import type { TopUser, UsageBySite, UsageTrend } from '@/types';
import { cn } from '@/lib/utils';

interface DashboardWidgetRendererProps {
    widget: WidgetConfig;
    data: {
        siteUsage: UsageBySite[];
        trends: UsageTrend[];
        topUsers: TopUser[];
        loading: boolean;
    };
}

// Reusing MetricCard for stat widgets
interface MetricCardRendererProps {
    title: string;
    value: string;
    icon: React.ElementType;
    color?: "primary" | "accent" | "success" | "warning" | "danger";
    onClick?: () => void;
    footer?: string;
}

const MetricCard = ({ title, value, icon: Icon, color = "primary", onClick, footer }: MetricCardRendererProps) => {
    const colors: Record<string, string> = {
        primary: "text-primary",
        accent: "text-accent",
        success: "text-emerald-500",
        warning: "text-amber-500",
        danger: "text-rose-500",
    };

    return (
        <div
            className={cn("flex flex-col h-full justify-between", onClick && "cursor-pointer group")}
            onClick={onClick}
        >
            <div className="flex justify-between items-start">
                <div className={cn("p-2 rounded-xl bg-white/5 border border-white/10 transition-colors", colors[color], onClick && "group-hover:bg-white/10")}>
                    <Icon className="w-5 h-5" />
                </div>
            </div>
            <div>
                <h3 className={cn("text-2xl font-bold tracking-tight text-white mt-2 transition-colors", onClick && "group-hover:text-primary")}>{value}</h3>
                <p className="text-sm text-muted-foreground mt-1">{title}</p>
                {footer && <p className="text-[10px] text-muted-foreground/50 mt-2">{footer}</p>}
            </div>
        </div>
    );
};

export function DashboardWidgetRenderer({ widget, data }: DashboardWidgetRendererProps) {
    const { trends, loading } = data;
    const router = useRouter();

    // --- CHART WIDGETS ---
    if (widget.id.includes('chart-throughput') || widget.id === 'throughput') {
        return <TrafficTrendChart data={trends} loading={loading} />;
    }

    // --- STAT WIDGETS ---

    if (widget.id.includes('stat-bandwidth') || widget.id === 'bandwidth') {
        const total = trends.reduce((acc, curr) => acc + curr.total_bytes, 0);
        const formatBytes = (bytes: number) => {
            if (bytes === 0) return "0 B";
            const k = 1024;
            const sizes = ["B", "KB", "MB", "GB", "TB", "PB"];
            const i = Math.floor(Math.log(bytes) / Math.log(k));
            return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
        };
        return (
            <MetricCard
                title="Total Traffic"
                value={formatBytes(total)}
                icon={Activity}
                color="success"
                onClick={() => router.push('/analytics')}
                footer="Click for detailed analysis"
            />
        );
    }

    // --- TABLE WIDGETS ---
    if (widget.id.includes('table-device-anomalies') || widget.id.includes('table-traffic-anomalies')) {
        return <AnomalyWidget />;
    }

    if (widget.id === 'problems' || widget.id.includes('table-problems')) {
        return <ActiveProblemsWidget />;
    }

    // --- FALLBACK / CUSTOM ---
    return (
        <div className="h-full flex items-center justify-center text-muted-foreground bg-white/5 rounded-xl border border-dashed border-white/10">
            <div className="text-center">
                <p className="text-xs font-mono mb-1">{widget.name}</p>
                <p className="text-[10px] opacity-50">Widget Content Placeholder</p>
            </div>
        </div>
    );
}
