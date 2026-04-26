import React from 'react';
import { cn } from "@/lib/utils";

interface FeatureStatusIndicatorProps {
    status: 'active' | 'inactive' | 'beta' | 'deprecated';
    className?: string;
}

export type FeatureStatus = 'active' | 'inactive' | 'beta' | 'deprecated';

export const FeatureStatusIndicator: React.FC<FeatureStatusIndicatorProps> = ({ status, className }) => {
    const colors = {
        active: "bg-[rgba(16,185,129,0.2)] text-emerald-400 border-[rgba(16,185,129,0.3)]",
        inactive: "bg-muted/50 text-muted-foreground border-border",
        beta: "bg-[rgba(79,70,229,0.2)] text-indigo-400 border-[rgba(79,70,229,0.3)]",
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
    <div className={`p-2 rounded border mb-4 flex items-center gap-2 ${status === 'active' ? 'bg-[rgba(16,185,129,0.1)] border-[rgba(16,185,129,0.2)]' :
        status === 'beta' ? 'bg-[rgba(79,70,229,0.1)] border-[rgba(79,70,229,0.2)]' :
            'bg-muted/30 border-border'
        }`}>
        <FeatureStatusIndicator status={status} />
        <div className="text-xs">{children}</div>
    </div>
);

export const IntegrationStatus = FeatureStatusIndicator;
export type IntegrationConnectionStatus = 'connected' | 'disconnected' | 'error' | 'syncing';
