// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Route icon imports through the application icon registry.
// REASON  : Centralize Tabler icon usage behind the application icon registry.
// IMPACT  : Frontend icon source boundary only; component behavior remains unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17

'use client';

/**
 * Top Talkers Widget - CNIAP v2
 * 
 * Shows top bandwidth consumers using standardized BaseWidget
 */

// ============================================================
// CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-08-29] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Consume the shared FastAPI top-talker contract.
// REASON      : The widget previously expected a legacy `{ top_talkers }`
//               envelope and camelCase fields that the endpoint does not send.
// RISK        : The widget silently rendered no data or undefined metrics.
// MITIGATION  : Reuse trafficApi, which unwraps the standard response and maps
//               the backend-supported `hours` query parameter.
// TESTING     : Required: frontend type-check, lint, unit tests, and build.
// APPROVAL    : Pending repository review.
// REF         : CNIAP-COLLECTOR-API-CONTRACT-2026-08-29
// ============================================================

import React, { useMemo } from 'react';
import { BaseWidget } from '@/components/widgets/base/BaseWidget';
import { useWidgetData } from '@/hooks/useWidgetData';
import { Users } from '@/lib/icons';
import type { BaseWidgetProps } from '@/types/widget-base';
import trafficApi, { type TopTalker } from '@/services/traffic-api';

// Combine legacy props with BaseWidgetProps
interface TopTalkersWidgetProps extends Partial<BaseWidgetProps> {
 className?: string;
 maxItems?: number;
 hours?: number;
 limit?: number;
}

export function TopTalkersWidget(props: TopTalkersWidgetProps) {
 const { className, maxItems = 5, hours = 24, limit, ...baseProps } = props;
 const requestedLimit = limit ?? maxItems;

 // Use standard hook for data fetching
 const { data: talkers, state, refresh } = useWidgetData<TopTalker[]>({
 queryKey: ['top-talkers', String(requestedLimit), String(hours)],
 refreshInterval: 60,
 fetchFn: async () => {
 const data = await trafficApi.getTopTalkers({ limit: requestedLimit, hours });
 return data.slice(0, requestedLimit);
 }
 });

 // Handle empty state explicitly to leverage BaseWidget's empty handling
 const derivedState = useMemo(() => {
 if (state.status === 'idle' && (!talkers || talkers.length === 0)) {
 return {
 ...state,
 status: 'empty' as const,
 error: undefined // Clear error if explicitly empty
 };
 }
 return state;
 }, [state, talkers]);

 return (
 <BaseWidget
 id="top-talkers"
 title="Top Talkers"
 {...baseProps} // Pass through any base props (like header config)
 className={className}
 state={derivedState}
 onRefresh={refresh}
 config={{
 ...baseProps.config,
 category: 'traffic',
 colorScheme: 'blue'
 }}
 action={
 <div className="flex items-center gap-1 opacity-50 text-[10px] font-bold tracking-wider">
 <Users className="w-3 h-3" />
 <span>Live Analysis</span>
 </div>
 }
 >
 {/* Only render content when idle and data exists - BaseWidget handles other states */}
 <div className="space-y-2">
 {talkers?.map((talker, index) => (
 <div key={talker.ip} className="px-3 py-2 rounded-lg bg-surface-1/40 border border-[rgba(255,255,255,0.05)] flex items-center gap-3 group hover:bg-[rgba(255,255,255,0.05)] transition-colors">
 <div className="w-6 h-6 rounded-full bg-[rgba(6,182,212,0.1)] flex items-center justify-center text-xs font-bold text-primary">
 {index + 1}
 </div>
 <div className="flex-1 min-w-0">
 <p className="text-xs text-foreground truncate font-medium group-hover:text-primary transition-colors">{talker.username || talker.ip}</p>
 <p className="text-[10px] text-foreground-muted">{talker.ip}{talker.mac ? ` · ${talker.mac}` : ''}</p>
 </div>
 <div className="text-right">
 <p className="text-xs text-foreground font-medium">{trafficApi.formatBytes(talker.bytes_total)}</p>
 <p className="text-[10px] text-foreground-muted">{talker.primary_app || 'Unknown application'}</p>
 </div>
 </div>
 ))}
 </div>
 </BaseWidget>
 );
}

export default TopTalkersWidget;
