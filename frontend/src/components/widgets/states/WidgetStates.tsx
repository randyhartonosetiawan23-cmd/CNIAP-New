/**
 * CNIAP v2 - Standardized Widget States
 * 
 * Professional loading, error, and empty states for all widgets
 * Ensures consistency across the entire dashboard
 */

import React from 'react';
import { cn } from '@/lib/utils';
import { 
  Loader2, 
  AlertCircle, 
  WifiOff, 
  Database, 
  Activity,
  BarChart3,
  Users,
  Network,
  Shield,
  Calendar,
  Info
} from 'lucide-react';
import { motion } from 'framer-motion';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/Tooltip';

// ============================================================================
// LOADING STATES
// ============================================================================

interface LoadingStateProps {
  message?: string;
  subMessage?: string;
  variant?: 'default' | 'spinner' | 'dots' | 'pulse' | 'skeleton';
  steps?: string[];
}

export function LoadingState({ 
  message = 'Loading data...', 
  subMessage,
  variant = 'default',
  steps
}: LoadingStateProps) {
  if (variant === 'skeleton') {
    return (
      <div className="h-full w-full p-4 space-y-4">
        <SkeletonChart />
        <SkeletonList />
      </div>
    );
  }

  if (variant === 'spinner') {
    return (
      <div className="flex flex-col items-center justify-center h-full py-12 text-muted-foreground gap-4" aria-live="polite">
        <div className="relative">
          <div className="w-12 h-12 border-4 border-[rgba(6,182,212,0.2)] border-t-primary rounded-full animate-spin" />
          <div className="absolute inset-0 w-12 h-12 border-4 border-transparent border-r-[rgba(6,182,212,0.4)] rounded-full animate-spin animation-delay-150" />
        </div>
        <div className="text-center">
          <div className="inline-flex items-center gap-2 text-[10px] uppercase tracking-[0.2em] text-[rgba(6,182,212,0.7)] mb-2">
            <span className="w-1.5 h-1.5 rounded-full bg-[rgba(6,182,212,0.7)]" />
            Syncing
          </div>
          <p className="text-sm font-semibold text-foreground/90">{message}</p>
          {subMessage && <p className="text-xs text-muted-foreground mt-1">{subMessage}</p>}
        </div>
        {steps && steps.length > 0 && (
          <div className="mt-2 w-full max-w-xs space-y-1 text-xs text-muted-foreground">
            {steps.map((step, index) => (
              <div key={step + index} className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[rgba(255,255,255,0.2)]" />
                <span>{step}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (variant === 'dots') {
    return (
      <div className="flex flex-col items-center justify-center h-full py-12 gap-4" aria-live="polite">
        <div className="flex gap-2">
          {[0, 1, 2].map((i) => (
            <motion.div
              key={i}
              className="w-3 h-3 rounded-full bg-primary"
              animate={{
                scale: [1, 1.5, 1],
                opacity: [0.5, 1, 0.5],
              }}
              transition={{
                duration: 1,
                repeat: Infinity,
                delay: i * 0.2,
              }}
            />
          ))}
        </div>
        <p className="text-sm font-medium text-muted-foreground">{message}</p>
        {subMessage && <p className="text-xs text-muted-foreground/70">{subMessage}</p>}
      </div>
    );
  }

  if (variant === 'pulse') {
    return (
      <div className="flex flex-col items-center justify-center h-full py-12 gap-4" aria-live="polite">
        <motion.div
          className="w-16 h-16 rounded-full bg-[rgba(6,182,212,0.2)] flex items-center justify-center"
          animate={{
            scale: [1, 1.1, 1],
            opacity: [0.5, 1, 0.5],
          }}
          transition={{
            duration: 2,
            repeat: Infinity,
          }}
        >
          <Activity className="w-8 h-8 text-primary" />
        </motion.div>
        <p className="text-sm font-semibold text-foreground/90">{message}</p>
        {subMessage && <p className="text-xs text-muted-foreground">{subMessage}</p>}
      </div>
    );
  }

  // Default variant
  return (
    <div className="flex items-center justify-center h-full py-12" aria-live="polite">
      <div className="flex items-center gap-3 text-muted-foreground">
        <Loader2 className="w-5 h-5 animate-spin text-primary" />
        <div className="flex flex-col">
          <span className="text-sm font-medium text-foreground/90">{message}</span>
          {subMessage && <span className="text-xs text-muted-foreground">{subMessage}</span>}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// ERROR STATES
// ============================================================================

interface ErrorStateProps {
  error?: Error | string;
  title?: string;
  retry?: () => void;
  variant?: 'network' | 'server' | 'permission' | 'default';
  help?: string;
  steps?: string[];
  meta?: { label: string; value: string }[];
}

export function ErrorState({ 
  error, 
  title = 'Failed to load data',
  retry,
  variant = 'default',
  help,
  steps,
  meta
}: ErrorStateProps) {
  const errorMessage = typeof error === 'string' ? error : error?.message || 'Unknown error occurred';

  const iconMap = {
    network: WifiOff,
    server: Database,
    permission: Shield,
    default: AlertCircle,
  };

  const Icon = iconMap[variant];

  return (
    <div className="flex flex-col items-center justify-center h-full py-12 px-6 text-center" aria-live="polite">
      <div className="relative mb-4">
        <div className="absolute inset-0 blur-2xl bg-red-500/20 rounded-full" />
        <div className="relative p-4 rounded-2xl border border-red-500/20 bg-red-500/10">
          <Icon className="w-8 h-8 text-red-400" />
        </div>
      </div>
      
      <div className="inline-flex items-center gap-2 text-[10px] uppercase tracking-[0.2em] text-red-300/80 mb-2">
        <span className="w-1.5 h-1.5 rounded-full bg-red-400" />
        Incident
      </div>
      <h3 className="text-sm font-semibold text-foreground mb-2">{title}</h3>
      
      <p className="text-xs text-muted-foreground max-w-xs">
        {errorMessage}
      </p>
      {help && (
        <p className="text-[11px] text-muted-foreground/80 max-w-xs mt-2">
          {help}
        </p>
      )}
      {steps && steps.length > 0 && (
        <div className="mt-4 w-full max-w-xs text-left space-y-1">
          {steps.map((step, index) => (
            <div key={step + index} className="flex items-start gap-2 text-[11px] text-muted-foreground">
              <span className="mt-1 h-1.5 w-1.5 rounded-full bg-red-400/60" />
              <span>{step}</span>
            </div>
          ))}
        </div>
      )}
      {meta && meta.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {meta.map((item) => (
            <div key={item.label} className="px-2 py-1 rounded-lg bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] text-[10px] uppercase tracking-widest text-muted-foreground">
              {item.label}: <span className="text-foreground/80">{item.value}</span>
            </div>
          ))}
        </div>
      )}

      {retry && (
        <button
          onClick={retry}
          className="mt-5 px-4 py-2 text-xs font-medium rounded-lg bg-[rgba(6,182,212,0.1)] hover:bg-[rgba(6,182,212,0.2)] text-primary transition-colors"
        >
          Try Again
        </button>
      )}
    </div>
  );
}

// ============================================================================
// EMPTY STATES
// ============================================================================

interface EmptyStateProps {
  title?: string;
  message?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  variant?: 'no-data' | 'no-results' | 'no-activity' | 'success';
  help?: string;
  tips?: string[];
  meta?: { label: string; value: string }[];
}

export function EmptyState({ 
  title = 'No data available',
  message = 'There is no data to display at this time',
  icon,
  action,
  variant = 'no-data',
  help,
  tips,
  meta
}: EmptyStateProps) {
  const defaultIcons = {
    'no-data': <Database className="w-10 h-10" />,
    'no-results': <BarChart3 className="w-10 h-10" />,
    'no-activity': <Activity className="w-10 h-10" />,
    'success': <Info className="w-10 h-10 text-emerald-400" />,
  };

  const displayIcon = icon || defaultIcons[variant];

  return (
    <div className="flex flex-col items-center justify-center h-full py-16 px-6 text-center bg-zinc-950">
      <div className={cn(
        "mb-6 text-zinc-700",
        variant === 'success' && "text-emerald-500/50"
      )}>
        {displayIcon}
      </div>

      <div className="flex items-center gap-2.5 text-[10px] font-black uppercase tracking-[0.3em] text-zinc-500 mb-2.5">
        <div className="w-1.5 h-1.5 rounded-none bg-zinc-700" />
        Ready
        {help && (
          <Tooltip>
            <TooltipTrigger asChild>
              <button className="ml-1 text-zinc-600 hover:text-zinc-400 transition-colors">
                <Info className="w-3.5 h-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="top" className="bg-zinc-900 border-zinc-800 rounded-none text-[10px] font-bold uppercase tracking-widest p-3">
              {help}
            </TooltipContent>
          </Tooltip>
        )}
      </div>
      
      <h3 className="text-[13px] font-black text-zinc-100 uppercase tracking-[0.2em] mb-2">{title}</h3>
      
      <p className="text-[11px] text-zinc-500 font-bold uppercase tracking-widest max-w-xs leading-relaxed">
        {message}
      </p>

      {tips && tips.length > 0 && (
        <div className="mt-8 w-full max-w-xs space-y-2 text-left">
          {tips.map((tip, index) => (
            <div key={tip + index} className="flex items-start gap-3 text-[10px] text-zinc-500 font-bold uppercase tracking-widest">
              <span className="mt-1 h-1.5 w-1.5 rounded-none bg-zinc-800" />
              <span className="leading-tight">{tip}</span>
            </div>
          ))}
        </div>
      )}

      {meta && meta.length > 0 && (
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          {meta.map((item) => (
            <div key={item.label} className="px-3 py-1.5 rounded-none bg-zinc-900 border border-zinc-800 text-[9px] font-black uppercase tracking-widest text-zinc-400">
              {item.label}: <span className="text-zinc-100 ml-1">{item.value}</span>
            </div>
          ))}
        </div>
      )}

      {action && (
        <div className="mt-8">
          {action}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// SPECIALIZED EMPTY STATES
// ============================================================================

export function NoTrafficState() {
  return (
    <EmptyState
      variant="no-activity"
      title="No Traffic Detected"
      message="No network activity recorded during this time window."
      help="Verify the selected scope, time range, and data source connection."
      tips={["Confirm sensor coverage for this segment.", "Expand the time range to capture low-volume traffic."]}
      icon={<Network className="w-12 h-12" />}
    />
  );
}

export function NoAlertsState() {
  return (
    <EmptyState
      variant="success"
      title="All Clear"
      message="No active anomalies detected. Systems are operating within baseline."
      help="This view only shows active alerts. Historical events are available in the audit log."
      tips={["Use filters to review alerts by severity.", "Check maintenance windows for muted signals."]}
      icon={<Shield className="w-12 h-12 text-green-400" />}
    />
  );
}

export function NoSessionsState() {
  return (
    <EmptyState
      variant="no-activity"
      title="No Active Sessions"
      message="No active user sessions detected at this moment."
      help="Session visibility depends on authentication and accounting sources."
      tips={["Validate the RADIUS/AAA feed is enabled.", "Check time range and site scope."]}
      icon={<Users className="w-12 h-12" />}
    />
  );
}

export function NoHistoryState() {
  return (
    <EmptyState
      variant="no-data"
      title="No Historical Data"
      message="Historical data is still building for this metric."
      help="Retention begins after the first successful ingest."
      tips={["Confirm the collector is online.", "Allow a few minutes for aggregation to complete."]}
      icon={<Calendar className="w-12 h-12" />}
    />
  );
}

// ============================================================================
// SKELETON LOADERS
// ============================================================================

export function SkeletonCard() {
  return (
    <div className="animate-pulse space-y-3 p-4">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-lg bg-[rgba(255,255,255,0.05)]" />
        <div className="flex-1 space-y-2">
          <div className="h-3 w-1/3 bg-[rgba(255,255,255,0.05)] rounded" />
          <div className="h-4 w-1/2 bg-[rgba(255,255,255,0.05)] rounded" />
        </div>
      </div>
    </div>
  );
}

export function SkeletonChart() {
  return (
    <div className="animate-pulse p-4 space-y-4">
      <div className="flex justify-between items-center">
        <div className="h-4 w-1/3 bg-[rgba(255,255,255,0.05)] rounded" />
        <div className="h-3 w-16 bg-[rgba(255,255,255,0.05)] rounded" />
      </div>
      <div className="h-48 bg-[rgba(255,255,255,0.05)] rounded-lg" />
    </div>
  );
}

export function SkeletonList() {
  return (
    <div className="animate-pulse divide-y divide-[rgba(255,255,255,0.05)]">
      {[1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="flex items-center gap-3 p-3">
          <div className="w-8 h-8 rounded-full bg-[rgba(255,255,255,0.05)]" />
          <div className="flex-1 space-y-2">
            <div className="h-3 w-2/3 bg-[rgba(255,255,255,0.05)] rounded" />
            <div className="h-2 w-1/3 bg-[rgba(255,255,255,0.05)] rounded" />
          </div>
        </div>
      ))}
    </div>
  );
}

// ============================================================================
// EXPORT ALL
// ============================================================================

export const WidgetStates = {
  Loading: LoadingState,
  Error: ErrorState,
  Empty: EmptyState,
  NoTraffic: NoTrafficState,
  NoAlerts: NoAlertsState,
  NoSessions: NoSessionsState,
  NoHistory: NoHistoryState,
  SkeletonCard,
  SkeletonChart,
  SkeletonList,
};
