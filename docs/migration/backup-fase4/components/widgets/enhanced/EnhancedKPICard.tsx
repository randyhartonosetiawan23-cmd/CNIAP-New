/**
 * Enhanced KPI Metric Card - CNIAP v2
 * 
 * Professional metric display with sparklines, trends, and color-coded indicators
 * Optimized with React.memo for performance
 */

import React, { memo, useMemo } from 'react';
import { cn } from '@/lib/utils';
import { motion } from 'framer-motion';
import { TrendingUp, TrendingDown, Minus, type LucideIcon } from 'lucide-react';
import { WidgetTheme, formatMetricValue } from '@/styles/widget-themes';
import { LineChart } from '@/components/charts/EnhancedCharts';

export interface KPIMetric {
  label: string;
  value: number;
  previousValue?: number;
  unit?: string;
  subtitle?: string; // Secondary label below main value
  format?: 'number' | 'percentage' | 'currency' | 'bytes' | 'duration';
  trend?: 'up' | 'down' | 'neutral';
  trendValue?: number; // Percentage change
  sparklineData?: number[]; // Historical data for mini chart
  color?: 'blue' | 'green' | 'red' | 'amber' | 'purple' | 'cyan';
  icon?: LucideIcon;
  status?: 'success' | 'warning' | 'error' | 'neutral';
  target?: number; // Optional target value
}

interface EnhancedKPICardProps {
  metric: KPIMetric;
  variant?: 'compact' | 'default' | 'detailed';
  showSparkline?: boolean;
  showTrend?: boolean;
  showIcon?: boolean;
  onClick?: () => void;
  className?: string;
}

export const EnhancedKPICard = memo(function EnhancedKPICard({
  metric,
  variant = 'default',
  showSparkline = true,
  showTrend = true,
  showIcon = true,
  onClick,
  className,
}: EnhancedKPICardProps) {
  const {
    label,
    value,
    previousValue,
    unit,
    subtitle,
    format = 'number',
    trend,
    trendValue,
    sparklineData,
    color = 'blue',
    icon: Icon,
    status,
    target,
  } = metric;

  // Memoize calculations to avoid unnecessary re-computation
  const calculatedTrend = useMemo(
    () =>
      trend ||
      (previousValue !== undefined
        ? value > previousValue
          ? 'up'
          : value < previousValue
          ? 'down'
          : 'neutral'
        : 'neutral'),
    [trend, value, previousValue]
  );

  const calculatedTrendValue = useMemo((): number => {
    if (trendValue !== undefined) return trendValue;
    if (previousValue === undefined || previousValue === 0) return 0;
    
    const change = ((value - previousValue) / previousValue) * 100;
    return isFinite(change) ? change : 0;
  }, [trendValue, value, previousValue]);

  // Format value based on format type (memoized)
  const formatValue = useMemo(() => {
    return (val: number | null | undefined): string => {
      if (val === null || val === undefined) return '0';
      
      switch (format) {
        case 'percentage':
          return `${val.toFixed(1)}%`;
        case 'currency':
          return `$${formatMetricValue(val)}`;
        case 'bytes':
          if (val >= 1e12) return `${(val / 1e12).toFixed(2)} TB`;
          if (val >= 1e9) return `${(val / 1e9).toFixed(2)} GB`;
          if (val >= 1e6) return `${(val / 1e6).toFixed(2)} MB`;
          if (val >= 1e3) return `${(val / 1e3).toFixed(2)} KB`;
          return `${val} B`;
        case 'duration':
          const hours = Math.floor(val / 3600);
          const minutes = Math.floor((val % 3600) / 60);
          return `${hours}h ${minutes}m`;
        default:
          return formatMetricValue(val);
      }
    };
  }, [format]);

  // Get color scheme (memoized)
  // Enhanced color mapping with more vibrant colors
  const colorScheme = useMemo((): string => {
    if (status) {
      return WidgetTheme.colors.status[status].primary;
    }

    const colorMap = {
      blue: WidgetTheme.colors.brand.primary[500],
      green: WidgetTheme.colors.status.success.primary,
      red: WidgetTheme.colors.status.error.primary,
      amber: WidgetTheme.colors.status.warning.primary,
      purple: WidgetTheme.colors.brand.accent[500],
      cyan: WidgetTheme.colors.brand.secondary[500],
    };

    return colorMap[color] || colorMap.blue;
  }, [status, color]);

  // Trend icon and color (memoized)
  const TrendIcon = useMemo(
    () =>
      calculatedTrend === 'up'
        ? TrendingUp
        : calculatedTrend === 'down'
        ? TrendingDown
        : Minus,
    [calculatedTrend]
  );

  const trendColor = useMemo(
    () =>
      calculatedTrend === 'up'
        ? 'text-success'
        : calculatedTrend === 'down'
        ? 'text-destructive'
        : 'text-muted-foreground',
    [calculatedTrend]
  );

  // Target progress (memoized)
  const targetProgress = useMemo((): number | undefined => {
    if (!target || target === 0) return undefined;
    const progress = (value / target) * 100;
    return isFinite(progress) ? progress : 0;
  }, [target, value]);

  if (variant === 'compact') {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        whileHover={{ scale: 1.02 }}
        onClick={onClick}
        className={cn(
          'relative overflow-hidden rounded-xl p-4 cursor-pointer transition-all duration-300',
          'bg-[rgba(255,255,255,0.03)] backdrop-blur-xl border border-[rgba(255,255,255,0.05)]',
          'hover:bg-[rgba(255,255,255,0.05)] hover:border-[rgba(255,255,255,0.1)] hover:shadow-lg',
          className
        )}
        style={{
          boxShadow: `0 4px 20px ${colorScheme}20`,
        }}
      >
        {/* Background gradient */}
        <div
          className="absolute inset-0 opacity-10"
          style={{
            background: `linear-gradient(135deg, ${colorScheme} 0%, transparent 100%)`,
          }}
        />

        <div className="relative z-10 flex items-center justify-between">
          <div className="flex-1">
            <p className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground font-semibold mb-1">{label}</p>
            <p className="text-3xl font-black text-foreground">
              {formatValue(value)}
              {unit && <span className="text-xs text-muted-foreground uppercase tracking-[0.2em] ml-2">{unit}</span>}
            </p>
          </div>

          {showIcon && Icon && (
            <div
              className="p-3 rounded-xl"
              style={{ backgroundColor: `${colorScheme}20` }}
            >
              <Icon className="w-5 h-5" style={{ color: colorScheme }} />
            </div>
          )}
        </div>

        {showTrend && (
          <div className="mt-2 flex items-center gap-1.5">
            <TrendIcon className={cn('w-3.5 h-3.5', trendColor)} />
            <span className={cn('text-xs font-medium', trendColor)}>
              {calculatedTrendValue >= 0 ? '+' : ''}
              {calculatedTrendValue.toFixed(1)}%
            </span>
            <span className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">vs last period</span>
          </div>
        )}
        {subtitle && (
          <p className="mt-1.5 text-[11px] text-muted-foreground font-medium">{subtitle}</p>
        )}
      </motion.div>
    );
  }

  if (variant === 'detailed') {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        whileHover={{ scale: 1.01 }}
        onClick={onClick}
        className={cn(
          'relative overflow-hidden rounded-2xl p-6 cursor-pointer transition-all duration-300',
          'bg-gradient-to-br from-[rgba(255,255,255,0.05)] to-[rgba(255,255,255,0.02)] backdrop-blur-xl border border-[rgba(255,255,255,0.1)]',
          'hover:from-[rgba(255,255,255,0.08)] hover:to-[rgba(255,255,255,0.03)] hover:border-[rgba(255,255,255,0.15)] hover:shadow-2xl',
          className
        )}
        style={{
          boxShadow: `0 8px 32px ${colorScheme}15`,
        }}
      >
        {/* Header with icon and label */}
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-3">
            {showIcon && Icon && (
              <div
                className="p-3 rounded-xl"
                style={{
                  backgroundColor: `${colorScheme}15`,
                  boxShadow: `0 4px 12px ${colorScheme}25`,
                }}
              >
                <Icon className="w-6 h-6" style={{ color: colorScheme }} />
              </div>
            )}
            <div>
              <h4 className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground font-semibold">{label}</h4>
              {showTrend && (
                <div className="flex items-center gap-1.5 mt-1">
                  <TrendIcon className={cn('w-3.5 h-3.5', trendColor)} />
                  <span className={cn('text-xs font-medium', trendColor)}>
                    {calculatedTrendValue >= 0 ? '+' : ''}
                    {calculatedTrendValue.toFixed(1)}%
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Main value */}
        <div className="mb-4">
          <p
            className="text-[42px] font-black tracking-tight"
            style={{ color: colorScheme }}
          >
            {formatValue(value)}
            {unit && (
              <span className="text-xs uppercase tracking-[0.2em] text-muted-foreground font-semibold ml-3">
                {unit}
              </span>
            )}
          </p>
          {subtitle && (
            <p className="text-[11px] text-muted-foreground mt-1 font-medium tracking-wide">
              {subtitle}
            </p>
          )}
        </div>

        {/* Sparkline */}
        {showSparkline && sparklineData && sparklineData.length > 0 && (
          <div className="h-16 -mx-2 mb-2">
            <LineChart
              data={[
                {
                  name: label,
                  data: sparklineData,
                  smooth: true,
                  areaStyle: true,
                  color: colorScheme,
                },
              ]}
              xAxis={sparklineData.map((_, i) => i.toString())}
              height={64}
              showLegend={false}
              showGrid={false}
            />
          </div>
        )}

        {/* Target progress */}
        {targetProgress !== undefined && (
          <div className="mt-4 pt-4 border-t border-[rgba(255,255,255,0.05)]">
            <div className="flex justify-between text-xs text-muted-foreground mb-2">
              <span>Target: {formatValue(target!)}</span>
              <span className="font-medium">{targetProgress.toFixed(1)}%</span>
            </div>
            <div className="h-1.5 rounded-full bg-[rgba(255,255,255,0.05)] overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${Math.min(targetProgress, 100)}%` }}
                transition={{ duration: 1, ease: 'easeOut' }}
                className="h-full rounded-full"
                style={{
                  backgroundColor: colorScheme,
                  boxShadow: `0 0 8px ${colorScheme}80`,
                }}
              />
            </div>
          </div>
        )}
      </motion.div>
    );
  }

  // Default variant
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ scale: 1.02 }}
      onClick={onClick}
      className={cn(
        'relative overflow-hidden rounded-xl p-5 cursor-pointer transition-all duration-300',
        'bg-gradient-to-br from-[rgba(255,255,255,0.05)] to-[rgba(255,255,255,0.02)] backdrop-blur-xl border border-[rgba(255,255,255,0.08)]',
        'hover:from-[rgba(255,255,255,0.07)] hover:to-[rgba(255,255,255,0.03)] hover:border-[rgba(255,255,255,0.12)] hover:shadow-xl',
        className
      )}
      style={{
        boxShadow: `0 4px 24px ${colorScheme}18`,
      }}
    >
      {/* Background accent */}
      <div
        className="absolute top-0 right-0 w-32 h-32 rounded-full blur-3xl opacity-20"
        style={{ backgroundColor: colorScheme }}
      />

      <div className="relative z-10">
        {/* Header */}
        <div className="flex items-center justify-between mb-3">
          <p className="text-[11px] text-muted-foreground font-semibold uppercase tracking-[0.2em]">
            {label}
          </p>
          {showIcon && Icon && (
            <Icon className="w-5 h-5 opacity-60" style={{ color: colorScheme }} />
          )}
        </div>

        {/* Value */}
        <p className="text-4xl font-black text-foreground mb-2">
          {formatValue(value)}
          {unit && <span className="text-xs uppercase tracking-[0.2em] text-muted-foreground ml-2">{unit}</span>}
        </p>

        {/* Trend and sparkline */}
        <div className="flex items-end justify-between">
          {showTrend && (
            <div className="flex items-center gap-1.5">
              <TrendIcon className={cn('w-4 h-4', trendColor)} />
              <span className={cn('text-sm font-semibold', trendColor)}>
                {calculatedTrendValue >= 0 ? '+' : ''}
                {calculatedTrendValue.toFixed(1)}%
              </span>
            </div>
          )}

          {showSparkline && sparklineData && sparklineData.length > 0 && (
            <div className="h-8 w-24">
              <LineChart
                data={[
                  {
                    name: label,
                    data: sparklineData,
                    smooth: true,
                    color: colorScheme,
                  },
                ]}
                xAxis={sparklineData.map((_, i) => i.toString())}
                height={32}
                showLegend={false}
                showGrid={false}
              />
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
});

/**
 * Grid layout for multiple KPI cards
 */
interface KPIGridProps {
  metrics: KPIMetric[];
  columns?: 2 | 3 | 4 | 6;
  variant?: 'compact' | 'default' | 'detailed';
  showSparklines?: boolean;
  showTrends?: boolean;
  showIcons?: boolean;
  onCardClick?: (metric: KPIMetric) => void;
  className?: string;
}

export function KPIGrid({
  metrics,
  columns = 3,
  variant = 'default',
  showSparklines = true,
  showTrends = true,
  showIcons = true,
  onCardClick,
  className,
}: KPIGridProps) {
  const gridCols = {
    2: 'grid-cols-1 md:grid-cols-2',
    3: 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3',
    4: 'grid-cols-1 md:grid-cols-2 lg:grid-cols-4',
    6: 'grid-cols-2 md:grid-cols-3 lg:grid-cols-6',
  };

  return (
    <div className={cn('grid gap-4', gridCols[columns], className)}>
      {metrics.map((metric, index) => (
        <EnhancedKPICard
          key={index}
          metric={metric}
          variant={variant}
          showSparkline={showSparklines}
          showTrend={showTrends}
          showIcon={showIcons}
          onClick={() => onCardClick?.(metric)}
        />
      ))}
    </div>
  );
}
