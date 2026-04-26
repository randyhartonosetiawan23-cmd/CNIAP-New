import React from "react";
import { ChevronRight } from "lucide-react";
import { HealthBadge, type SystemHealth } from "@/components/ui/SystemHealthIndicator";

export interface SectionHeaderProps {
    title: string;
    status?: SystemHealth;
    icon: React.ElementType;
    onViewAll?: () => void;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({ title, status, icon: Icon, onViewAll }) => {
    return (
        <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
                <div className="p-1.5 rounded-lg bg-[rgba(6,182,212,0.1)] ring-1 ring-[rgba(6,182,212,0.2)]">
                    <Icon className="w-4 h-4 text-primary" />
                </div>
                <h3 className="text-sm font-semibold text-foreground tracking-wide">{title}</h3>
                {status && <HealthBadge status={status} size="sm" showLabel={false} />}
            </div>
            {onViewAll && (
                <button
                    onClick={onViewAll}
                    className="flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-primary transition-all hover:translate-x-0.5 duration-200"
                >
                    View All
                    <ChevronRight className="w-3 h-3" />
                </button>
            )}
        </div>
    );
};
