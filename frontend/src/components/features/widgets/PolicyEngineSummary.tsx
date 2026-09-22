// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Route icon imports through the application icon registry.
// REASON  : Centralize Tabler icon usage behind the application icon registry.
// IMPACT  : Frontend icon source boundary only; component behavior remains unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17

import React from "react";
import { Clock, Shield } from "@/lib/icons";
import { SectionHeader } from "./SectionHeader";
import { MetricCard } from "@/components/ui/MetricCard";
import type { SystemHealth } from "@/components/ui/SystemHealthIndicator";

export interface PolicyEngineStatus {
 status: SystemHealth;
 activeRules: number;
 totalHits24h: number;
 deniedRequests24h: number;
 lastEvaluation: string;
}

interface PolicyEngineSummaryProps {
 data: PolicyEngineStatus;
 onNavigate?: (path: string) => void;
}

export const PolicyEngineSummary: React.FC<PolicyEngineSummaryProps> = ({ data, onNavigate }) => {
 return (
 <div>
 <SectionHeader
 title="Policy Engine"
 status={data.status}
 icon={Shield}
 onViewAll={() => onNavigate?.("/policy")}
 />
 <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
 <MetricCard
 variant="compact"
 title="Active Rules"
 value={data.activeRules.toString()}
 icon={<Shield />}
 color="primary"
 />
 <MetricCard
 variant="compact"
 title="Hits (24h)"
 value={data.totalHits24h.toLocaleString()}
 color="info"
 />
 <MetricCard
 variant="compact"
 title="Denied (24h)"
 value={data.deniedRequests24h.toLocaleString()}
 color={data.deniedRequests24h > 1000 ? "warning" : "success"}
 />
 <MetricCard
 variant="compact"
 title="Last Eval"
 value={new Date(data.lastEvaluation).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
 icon={<Clock />}
 color="primary"
 />
 </div>
 </div>
 );
};
