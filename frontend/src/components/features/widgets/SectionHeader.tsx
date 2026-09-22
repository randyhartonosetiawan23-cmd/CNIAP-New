// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Replace broad transition-all utilities with explicit interaction transitions.
// REASON  : Broad transitions animated unrelated layout properties and made dense enterprise screens feel imprecise.
// IMPACT  : Frontend transition styling only; state, layout logic, handlers, and data flows remain unchanged.
// REF     : UI-INTERACTION-CONSISTENCY-2026-09-17

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Route icon imports through the application icon registry.
// REASON  : Centralize Tabler icon usage behind the application icon registry.
// IMPACT  : Frontend icon source boundary only; component behavior remains unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17

import React from "react";
import { ChevronRight } from "@/lib/icons";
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
  className="flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-primary transition-[color,transform] hover:translate-x-0.5 duration-200"
 >
 View All
 <ChevronRight className="w-3 h-3" />
 </button>
 )}
 </div>
 );
};
