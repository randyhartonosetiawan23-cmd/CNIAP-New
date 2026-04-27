import React from 'react';
import { cn } from "@/lib/utils";
import { Globe, Building, Layout, Server, User } from "lucide-react";

interface GlobalContextBarProps {
    scope: {
        type: 'global' | 'site' | 'building' | 'floor' | 'device' | 'user';
        label: string;
    };
    className?: string;
}

export const ScopeContextBadge: React.FC<GlobalContextBarProps> = ({ scope, className }) => {
    const icons = {
        global: Globe,
        site: Globe,
        building: Building,
        floor: Layout,
        device: Server,
        user: User
    };

    const Icon = icons[scope.type] || Globe;

    return (
        <div className={cn(
            "inline-flex items-center gap-2 rounded-full border border-border/60 bg-surface-1/70 px-3 py-1.5 backdrop-blur-sm",
            className
        )}>
            <Icon className="h-3.5 w-3.5 text-primary" />
            <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{scope.type}:</span>
            <span className="text-xs font-bold text-foreground">{scope.label}</span>
        </div>
    );
};

// Backward compatibility for existing imports.
export const GlobalContextBar = ScopeContextBadge;
