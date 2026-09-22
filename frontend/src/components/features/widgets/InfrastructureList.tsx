// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Replace broad transition-all utilities with explicit interaction transitions.
// REASON  : Broad transitions animated unrelated layout properties and made dense enterprise screens feel imprecise.
// IMPACT  : Frontend transition styling only; state, layout logic, handlers, and data flows remain unchanged.
// REF     : UI-INTERACTION-CONSISTENCY-2026-09-17

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Remove physical hover and press transforms from enterprise interactions.
// REASON  : Scale and rotate utilities caused layout jitter and inconsistent control affordances.
// IMPACT  : Frontend interaction presentation only; handlers, state, and data flows remain unchanged.
// REF     : UI-INTERACTION-STABILITY-2026-09-17

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Route icon imports through the application icon registry.
// REASON  : Centralize Tabler icon usage behind the application icon registry.
// IMPACT  : Frontend icon source boundary only; component behavior remains unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17

import React, { memo } from 'react';
import { Card } from '@/components/ui/Card';
import { Server, ExternalLink } from '@/lib/icons';

interface InfraItem {
 name: string;
 status: 'online' | 'warning' | 'offline';
 uptime: string;
 msg?: string;
}

interface InfrastructureListProps {
 items: InfraItem[];
 onOpenExternal?: () => void;
}

const STATUS_COLORS = {
 online: { ping: 'bg-emerald-400', dot: 'bg-emerald-500' },
 warning: { ping: 'bg-amber-400', dot: 'bg-amber-500' },
 offline: { ping: 'bg-rose-400', dot: 'bg-rose-500' }
} as const;

// Memoized item for performance
const InfraItemCard = memo(function InfraItemCard({ item }: { item: InfraItem }) {
 const colors = STATUS_COLORS[item.status];
 return (
 <div className="group p-3 rounded-lg bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.05)] hover:border-[rgba(255,255,255,0.1)] hover:bg-[rgba(255,255,255,0.1)] transition-colors cursor-pointer">
 <div className="flex items-center justify-between">
 <div className="flex items-center gap-3">
 <div className="relative flex items-center justify-center w-2 h-2">
 <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${colors.ping}`} />
 <span className={`relative inline-flex rounded-full h-2 w-2 ${colors.dot}`} />
 </div>
 <div>
 <p className="text-sm font-medium text-gray-200 group-hover:text-white transition-colors">{item.name}</p>
 <p className="text-[10px] text-gray-500">{item.uptime} uptime {item.msg && `• ${item.msg}`}</p>
 </div>
 </div>
  <Server className="w-3.5 h-3.5 text-gray-600 group-hover:text-indigo-400 transition-[color,opacity] opacity-0 group-hover:opacity-100" />
 </div>
 </div>
 );
});

function InfrastructureListComponent({ items, onOpenExternal }: InfrastructureListProps) {
 // Calculate uptime percentage
 const uptimePercent = items.length > 0
 ? Math.round((items.filter(i => i.status === 'online').length / items.length) * 100)
 : 0;

 return (
 <Card className="p-4 flex flex-col h-full max-h-[724px]">
 <div className="flex items-center justify-between mb-4">
 <h3 className="text-sm font-medium text-gray-400 tracking-wider">Infrastructure Health</h3>
 <span className={`text-xs px-2 py-0.5 rounded border ${uptimePercent >= 95
 ? 'text-emerald-400 bg-[rgba(16,185,129,0.1)] border-[rgba(16,185,129,0.2)]'
 : 'text-amber-400 bg-amber-500/10 border-amber-500/20'
 }`}>
 {uptimePercent}% Uptime
 </span>
 </div>

 <div className="space-y-2 flex-1 overflow-y-auto pr-1 custom-scrollbar">
 {items.map((item, i) => (
 <InfraItemCard key={`${item.name}-${i}`} item={item} />
 ))}
 </div>

 <div className="pt-4 mt-2 border-t border-[rgba(255,255,255,0.05)]">
 <button
 onClick={onOpenExternal}
 className="w-full py-2 flex items-center justify-center gap-2 text-xs font-medium text-indigo-300 bg-[rgba(79,70,229,0.1)] border border-[rgba(79,70,229,0.2)] rounded-lg hover:bg-[rgba(79,70,229,0.2)] transition-colors group"
 >
 <ExternalLink className="w-3 h-3  transition-transform" />
 Open Zabbix Console
 </button>
 </div>
 </Card>
 );
}

export const InfrastructureList = memo(InfrastructureListComponent);

