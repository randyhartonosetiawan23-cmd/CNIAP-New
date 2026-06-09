/**
 * CNIAP v2 - Enterprise Tooltips
 * Professional tooltip system untuk widget explanations
 */

'use client';

import React, { useState, useRef, useEffect } from 'react';
import { HelpCircle, TrendingUp, AlertCircle } from 'lucide-react';

// ===== BASE TOOLTIP =====

interface EnterpriseTooltipProps {
  children: React.ReactNode;
  content: React.ReactNode;
  side?: 'top' | 'right' | 'bottom' | 'left';
  delayDuration?: number;
}

export function EnterpriseTooltip({ 
  children, 
  content, 
  side = 'top',
  delayDuration = 200 
}: EnterpriseTooltipProps) {
  const [isVisible, setIsVisible] = useState(false);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  const showTooltip = () => {
    timeoutRef.current = setTimeout(() => setIsVisible(true), delayDuration);
  };

  const hideTooltip = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setIsVisible(false);
  };

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  const positionClasses = {
    top: 'bottom-full left-1/2 -translate-x-1/2 mb-2',
    bottom: 'top-full left-1/2 -translate-x-1/2 mt-2',
    left: 'right-full top-1/2 -translate-y-1/2 mr-2',
    right: 'left-full top-1/2 -translate-y-1/2 ml-2',
  };

  return (
    <div 
      className="relative inline-block"
      onMouseEnter={showTooltip}
      onMouseLeave={hideTooltip}
    >
      {children}
      {isVisible && (
        <div 
          className={`absolute z-50 ${positionClasses[side]} w-max max-w-xs`}
          role="tooltip"
        >
          <div className="bg-gray-900 text-white text-sm rounded-lg shadow-xl border border-[rgba(255,255,255,0.1)] p-3">
            {content}
          </div>
        </div>
      )}
    </div>
  );
}

// ===== HELP TOOLTIP =====

export function HelpTooltip({ 
  title, 
  description,
  children 
}: { 
  title: string; 
  description: string;
  children: React.ReactNode;
}) {
  return (
    <EnterpriseTooltip
      content={
        <div className="space-y-2">
          <div className="flex items-start gap-2">
            <HelpCircle className="w-4 h-4 text-blue-400 mt-0.5 flex-shrink-0" />
            <div>
              <p className="font-semibold text-xs mb-1">{title}</p>
              <p className="text-xs text-gray-400 leading-relaxed">{description}</p>
            </div>
          </div>
        </div>
      }
    >
      {children}
    </EnterpriseTooltip>
  );
}

// ===== METRIC TOOLTIP =====

export function MetricTooltip({ 
  metric, 
  description,
  calculation,
  children 
}: { 
  metric: string; 
  description: string;
  calculation?: string;
  children: React.ReactNode;
}) {
  return (
    <EnterpriseTooltip
      content={
        <div className="space-y-2">
          <div>
            <p className="font-semibold text-xs text-primary mb-1">{metric}</p>
            <p className="text-xs text-gray-400 leading-relaxed">{description}</p>
          </div>
          {calculation && (
            <div className="pt-2 border-t border-[rgba(255,255,255,0.1)]">
              <p className="text-xs text-gray-400">
                <span className="font-medium">Calculation:</span> {calculation}
              </p>
            </div>
          )}
        </div>
      }
    >
      {children}
    </EnterpriseTooltip>
  );
}

// ===== STATUS TOOLTIP =====

export function StatusTooltip({ 
  status, 
  description,
  lastUpdated,
  children 
}: { 
  status: 'healthy' | 'warning' | 'critical' | 'unknown';
  description: string;
  lastUpdated?: string;
  children: React.ReactNode;
}) {
  const statusConfig = {
    healthy: {
      color: 'text-green-400',
      bg: 'bg-green-500/10',
      label: 'Healthy',
    },
    warning: {
      color: 'text-amber-400',
      bg: 'bg-amber-500/10',
      label: 'Warning',
    },
    critical: {
      color: 'text-red-400',
      bg: 'bg-red-500/10',
      label: 'Critical',
    },
    unknown: {
      color: 'text-gray-400',
      bg: 'bg-[rgba(107,114,128,0.1)]',
      label: 'Unknown',
    },
  };

  const config = statusConfig[status];

  return (
    <EnterpriseTooltip
      content={
        <div className="space-y-2">
          <div className={`inline-flex items-center gap-2 px-2 py-1 rounded ${config.bg}`}>
            <div className={`w-2 h-2 rounded-full ${config.color} animate-pulse`} />
            <span className={`text-xs font-semibold ${config.color}`}>{config.label}</span>
          </div>
          <p className="text-xs text-gray-400 leading-relaxed">{description}</p>
          {lastUpdated && (
            <p className="text-xs text-gray-400 pt-2 border-t border-[rgba(255,255,255,0.1)]">
              Updated: {lastUpdated}
            </p>
          )}
        </div>
      }
    >
      {children}
    </EnterpriseTooltip>
  );
}

// ===== TREND TOOLTIP =====

export function TrendTooltip({ 
  current, 
  previous,
  unit,
  period = '24h',
  children 
}: { 
  current: number; 
  previous: number;
  unit: string;
  period?: string;
  children: React.ReactNode;
}) {
  const change = current - previous;
  const changePercent = previous !== 0 ? ((change / previous) * 100).toFixed(1) : '0.0';
  const isPositive = change >= 0;

  return (
    <EnterpriseTooltip
      content={
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <TrendingUp className={`w-4 h-4 ${isPositive ? 'text-green-400' : 'text-red-400 rotate-180'}`} />
            <span className={`text-sm font-semibold ${isPositive ? 'text-green-400' : 'text-red-400'}`}>
              {isPositive ? '+' : ''}{changePercent}%
            </span>
          </div>
          <div className="text-xs text-gray-400 space-y-1">
            <div className="flex justify-between">
              <span>Current:</span>
              <span className="font-medium">{current.toFixed(2)} {unit}</span>
            </div>
            <div className="flex justify-between">
              <span>Previous ({period}):</span>
              <span className="font-medium">{previous.toFixed(2)} {unit}</span>
            </div>
            <div className="flex justify-between pt-1 border-t border-[rgba(255,255,255,0.1)]">
              <span>Change:</span>
              <span className={`font-medium ${isPositive ? 'text-green-400' : 'text-red-400'}`}>
                {isPositive ? '+' : ''}{change.toFixed(2)} {unit}
              </span>
            </div>
          </div>
        </div>
      }
    >
      {children}
    </EnterpriseTooltip>
  );
}

// ===== WARNING TOOLTIP =====

export function WarningTooltip({ 
  message, 
  recommendation,
  children 
}: { 
  message: string; 
  recommendation?: string;
  children: React.ReactNode;
}) {
  return (
    <EnterpriseTooltip
      content={
        <div className="space-y-2">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-amber-400 mt-0.5 flex-shrink-0" />
            <div>
              <p className="text-xs text-amber-400 font-semibold mb-1">Warning</p>
              <p className="text-xs text-gray-400 leading-relaxed">{message}</p>
            </div>
          </div>
          {recommendation && (
            <div className="pt-2 border-t border-[rgba(255,255,255,0.1)]">
              <p className="text-xs text-gray-400">
                <span className="font-medium">Recommendation:</span> {recommendation}
              </p>
            </div>
          )}
        </div>
      }
    >
      {children}
    </EnterpriseTooltip>
  );
}

// ===== COMMON PRESETS =====

export const CommonTooltips = {
  RefreshRate: ({ children }: { children: React.ReactNode }) => (
    <MetricTooltip
      metric="Refresh Rate"
      description="How often this widget fetches new data from the monitoring service"
      calculation="Updates every N seconds based on configuration"
    >
      {children}
    </MetricTooltip>
  ),

  TimeRange: ({ children }: { children: React.ReactNode }) => (
    <HelpTooltip
      title="Time Range"
      description="Select the time period for displaying historical data"
    >
      {children}
    </HelpTooltip>
  ),

  Bandwidth: ({ children }: { children: React.ReactNode }) => (
    <MetricTooltip
      metric="Bandwidth"
      description="The rate of data transfer measured in bits per second"
      calculation="Inbound + Outbound traffic rates"
    >
      {children}
    </MetricTooltip>
  ),

  Latency: ({ children }: { children: React.ReactNode }) => (
    <MetricTooltip
      metric="Latency"
      description="The time delay between request and response in milliseconds"
      calculation="Round-trip time (RTT) average"
    >
      {children}
    </MetricTooltip>
  ),

  PacketLoss: ({ children }: { children: React.ReactNode }) => (
    <WarningTooltip
      message="Packet loss indicates data packets failed to reach destination"
      recommendation="Investigate network issues if packet loss exceeds 1%"
    >
      {children}
    </WarningTooltip>
  ),
};
