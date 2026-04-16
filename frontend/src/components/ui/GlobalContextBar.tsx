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

export const GlobalContextBar: React.FC<GlobalContextBarProps> = ({ scope, className }) => {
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
            "flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface/50 border border-white/10 backdrop-blur-sm",
            className
        )}>
            <Icon className="w-3.5 h-3.5 text-indigo-400" />
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{scope.type}:</span>
            <span className="text-xs font-bold text-foreground">{scope.label}</span>
        </div>
    );
};
