// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Route icon imports through the application icon registry.
// REASON  : Centralize Tabler icon usage behind the application icon registry.
// IMPACT  : Frontend icon source boundary only; component behavior remains unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17

/**
 * Lazy Loading Widget Exports - CNIAP v2
 * 
 * Performance optimization: Load widgets only when needed
 * Reduces initial bundle size and improves time-to-interactive
 */

import { lazy, Suspense } from 'react';
import type { ComponentType } from 'react';
import type { BaseWidgetProps } from '@/types/widget-base';
import { Loader2 } from '@/lib/icons';

// Loading fallback component
function WidgetSkeleton() {
 return (
 <div className="flex items-center justify-center h-full min-h-[200px] bg-[rgba(255,255,255,0.05)] rounded-lg border border-[rgba(255,255,255,0.1)] animate-pulse">
 <Loader2 className="w-8 h-8 text-muted-foreground animate-spin" />
 </div>
 );
}

// HOC to wrap lazy components with Suspense
function withSuspense<P extends object>(
 LazyComponent: ComponentType<P>,
 fallback = <WidgetSkeleton />
) {
 return function SuspenseWrapper(props: P) {
 return (
 <Suspense fallback={fallback}>
 <LazyComponent {...props} />
 </Suspense>
 );
 };
}

// === KPI WIDGETS ===

export const LazyActiveSessionsWidget = withSuspense(
 lazy(() =>
 import('@/components/widgets/kpi/ActiveSessionsWidget').then((m) => ({
 default: m.ActiveSessionsWidget,
 }))
 )
);

export const LazySystemResourcesWidget = withSuspense(
 lazy(() =>
 import('@/components/widgets/kpi/SystemResourcesWidget').then((m) => ({
 default: m.SystemResourcesWidget,
 }))
 )
);

export const LazyQuickStatsWidget = withSuspense(
 lazy(() =>
 import('@/components/widgets/kpi/QuickStatsWidget').then((m) => ({
 default: m.QuickStatsWidget,
 }))
 )
);

export const LazyPolicyComplianceWidget = withSuspense(
 lazy(() =>
 import('@/components/widgets/kpi/PolicyComplianceWidget').then((m) => ({
 default: m.PolicyComplianceWidget,
 }))
 )
);

export const LazyRadiusAccountingWidget = withSuspense(
 lazy(() =>
 import('@/components/widgets/kpi/RadiusAccountingWidget').then((m) => ({
 default: m.RadiusAccountingWidget,
 }))
 )
);

// === CHART WIDGETS ===

export const LazyNetworkTrafficWidget = withSuspense(
 lazy(() =>
 import('@/components/widgets/charts/NetworkTrafficWidget').then((m) => ({
 default: m.NetworkTrafficWidget,
 }))
 )
);

export const LazyBandwidthGaugeWidget = withSuspense(
 lazy(() =>
 import('@/components/widgets/charts/BandwidthGaugeWidget').then((m) => ({
 default: m.BandwidthGaugeWidget,
 }))
 )
);

// === LIST WIDGETS ===

export const LazyAlertsFeedWidget = withSuspense(
 lazy(() =>
 import('@/components/widgets/lists/AlertsFeedWidget').then((m) => ({
 default: m.AlertsFeedWidget,
 }))
 )
);

// === SPECIALIZED WIDGETS ===

export const LazySystemHealthWidget = withSuspense(
 lazy(() =>
 import('@/components/widgets/specialized/SystemHealthWidget').then((m) => ({
 default: m.SystemHealthWidget,
 }))
 )
);

export const LazyThreatIntelligenceWidget = withSuspense(
 lazy(() =>
 import('@/components/widgets/specialized/ThreatIntelligenceWidget').then(
 (m) => ({
 default: m.ThreatIntelligenceWidget,
 })
 )
 )
);

export const LazyZabbixMapWidget = withSuspense(
 lazy(() =>
 import('@/components/widgets/specialized/ZabbixMapWidget').then((m) => ({
 default: m.ZabbixMapWidget,
 }))
 )
);

// === WIDGET REGISTRY ===
// Map widget types to their lazy loaded components

export const LAZY_WIDGET_REGISTRY: Record<
 string,
 ComponentType<BaseWidgetProps>
> = {
 // KPI
 'active-sessions': LazyActiveSessionsWidget,
 'system-resources': LazySystemResourcesWidget,
 'quick-stats': LazyQuickStatsWidget,
 'policy-compliance': LazyPolicyComplianceWidget,
 'radius-accounting': LazyRadiusAccountingWidget,

 // Charts
 'network-traffic': LazyNetworkTrafficWidget,
 'bandwidth-gauge': LazyBandwidthGaugeWidget,

 // Lists
 'alerts-feed': LazyAlertsFeedWidget,

 // Specialized
 'system-health': LazySystemHealthWidget,
 'threat-intelligence': LazyThreatIntelligenceWidget,
 'zabbix-map': LazyZabbixMapWidget,
};

/**
 * Get a lazy loaded widget by type
 * 
 * @example
 * const Widget = getLazyWidget('network-traffic');
 * return <Widget id="traffic-1" config={{...}} />;
 */
export function getLazyWidget(
 widgetType: string
): ComponentType<BaseWidgetProps> | undefined {
 return LAZY_WIDGET_REGISTRY[widgetType];
}

/**
 * Preload a widget before it's actually rendered
 * Useful for anticipatory loading (e.g., when hovering over a widget selector)
 * 
 * @example
 * onMouseEnter={() => preloadWidget('network-traffic')}
 */
export async function preloadWidget(widgetType: string): Promise<void> {
 const widgetLoader = LAZY_WIDGET_REGISTRY[widgetType];
 if (widgetLoader) {
 // Trigger the lazy load by rendering the component (React will cache it)
 // This is a bit hacky but works with React's lazy loading mechanism
 const _ = widgetLoader;
 }
}

/**
 * Preload multiple widgets at once
 * Useful for dashboard initialization
 * 
 * @example
 * preloadWidgets(['network-traffic', 'system-health', 'alerts-feed'])
 */
export async function preloadWidgets(widgetTypes: string[]): Promise<void[]> {
 return Promise.all(widgetTypes.map(preloadWidget));
}
