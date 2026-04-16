import React from 'react';
import { cn } from "@/lib/utils";

interface FeatureStatusIndicatorProps {
    status: 'active' | 'inactive' | 'beta' | 'deprecated';
    className?: string;
}

export type FeatureStatus = 'active' | 'inactive' | 'beta' | 'deprecated';

export const FeatureStatusIndicator: React.FC<FeatureStatusIndicatorProps> = ({ status, className }) => {
    const colors = {
        active: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30",
        inactive: "bg-muted/50 text-muted-foreground border-border",
        beta: "bg-indigo-500/20 text-indigo-400 border-indigo-500/30",
        deprecated: "bg-orange-500/20 text-orange-400 border-orange-500/30"
    };

    return (
        <span className={cn(
            "px-2 py-0.5 rounded text-[10px] font-medium uppercase tracking-wider border",
            colors[status as keyof typeof colors] || colors.inactive,
            className
        )}>
            {status}
        </span>
    );
};

// Export alias for compatibility
export const FeatureStatusBadge = FeatureStatusIndicator;

export const FeatureStatusBanner = ({ status, children }: { status: FeatureStatus; children: React.ReactNode }) => (
    <div className={`p-2 rounded border mb-4 flex items-center gap-2 ${status === 'active' ? 'bg-emerald-500/10 border-emerald-500/20' :
        status === 'beta' ? 'bg-indigo-500/10 border-indigo-500/20' :
            'bg-muted/30 border-border'
        }`}>
        <FeatureStatusIndicator status={status} />
        <div className="text-xs">{children}</div>
    </div>
);

export const IntegrationStatus = FeatureStatusIndicator;
export type IntegrationConnectionStatus = 'connected' | 'disconnected' | 'error' | 'syncing';
