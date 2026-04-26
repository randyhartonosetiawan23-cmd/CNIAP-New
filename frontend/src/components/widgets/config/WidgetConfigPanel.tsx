/**
 * Widget Configuration Panel - CNIAP v2
 * 
 * Comprehensive configuration UI for customizing widget settings
 * Supports time ranges, data sources, refresh intervals, themes, and more
 */

'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Settings,
  Clock,
  RefreshCw,
  Palette,
  Database,
  Filter,
  Save,
  X,
  BarChart3,
  Calendar,
  Gauge,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

// === CONFIGURATION TYPES ===

export interface TimeRange {
  label: string;
  value: string;
  duration: number; // in seconds
}

export interface DataSource {
  id: string;
  name: string;
  provider: 'api' | 'internal' | 'zabbix' | 'prometheus' | 'grafana' | 'radius' | 'postgres' | 'rust';
  icon?: LucideIcon;
  description?: string;
  params?: Record<string, unknown>;
  endpoint?: string;
}

export interface ChartType {
  id: string;
  name: string;
  icon: LucideIcon;
}

export interface WidgetConfig {
  // Time settings
  timeRange?: TimeRange;
  refreshInterval?: number; // seconds
  
  // Data settings
  dataSource?: DataSource;
  filters?: Record<string, unknown>;
  scope?: { type: 'global' | 'region' | 'building' | 'floor' | 'room' | 'device' | 'site' | 'user'; id?: string; label?: string };
  
  // Display settings
  chartType?: ChartType;
  colorScheme?: string;
  showLegend?: boolean;
  showGrid?: boolean;
  
  // Layout settings
  title?: string;
  height?: number;
  
  // Advanced
  customParams?: Record<string, unknown>;
}

export interface WidgetConfigPanelProps {
  isOpen: boolean;
  onClose: () => void;
  config: WidgetConfig;
  onChange: (config: WidgetConfig) => void;
  onSave: (config: WidgetConfig) => void;
  widgetType?: 'kpi' | 'chart' | 'list' | 'map' | 'table';
}

// === PRESET DATA ===

const TIME_RANGES: TimeRange[] = [
  { label: 'Last 5 minutes', value: '5m', duration: 300 },
  { label: 'Last 15 minutes', value: '15m', duration: 900 },
  { label: 'Last 30 minutes', value: '30m', duration: 1800 },
  { label: 'Last 1 hour', value: '1h', duration: 3600 },
  { label: 'Last 3 hours', value: '3h', duration: 10800 },
  { label: 'Last 6 hours', value: '6h', duration: 21600 },
  { label: 'Last 12 hours', value: '12h', duration: 43200 },
  { label: 'Last 24 hours', value: '24h', duration: 86400 },
  { label: 'Last 7 days', value: '7d', duration: 604800 },
  { label: 'Last 30 days', value: '30d', duration: 2592000 },
];

type ScopeType = NonNullable<WidgetConfig['scope']>['type'];

const SCOPE_TYPES = [
  { id: 'global', label: 'Global' },
  { id: 'region', label: 'Region' },
  { id: 'site', label: 'Site' },
  { id: 'building', label: 'Building' },
  { id: 'floor', label: 'Floor' },
  { id: 'room', label: 'Room' },
  { id: 'device', label: 'Device' },
  { id: 'user', label: 'User' },
];

const REFRESH_INTERVALS = [
  { label: 'Off', value: 0 },
  { label: '5 seconds', value: 5 },
  { label: '10 seconds', value: 10 },
  { label: '30 seconds', value: 30 },
  { label: '1 minute', value: 60 },
  { label: '5 minutes', value: 300 },
  { label: '15 minutes', value: 900 },
  { label: '30 minutes', value: 1800 },
  { label: '1 hour', value: 3600 },
];

const DATA_SOURCES: DataSource[] = [
  { id: 'api', name: 'API Service', provider: 'api', icon: Database, description: 'Standard CNIAP API endpoints' },
  { id: 'internal', name: 'Internal Database', provider: 'internal', icon: Database, description: 'Direct internal data access' },
  { id: 'zabbix', name: 'Zabbix Monitoring', provider: 'zabbix', icon: Gauge, description: 'Zabbix telemetry and events' },
  { id: 'prometheus', name: 'Prometheus Metrics', provider: 'prometheus', icon: BarChart3, description: 'Prometheus time series metrics' },
  { id: 'grafana', name: 'Grafana Dashboard', provider: 'grafana', icon: BarChart3, description: 'Embedded Grafana panels' },
  { id: 'radius', name: 'RADIUS AAA', provider: 'radius', icon: Gauge, description: 'AAA sessions and accounting' },
];

const CHART_TYPES: ChartType[] = [
  { id: 'line', name: 'Line Chart', icon: BarChart3 },
  { id: 'bar', name: 'Bar Chart', icon: BarChart3 },
  { id: 'pie', name: 'Pie Chart', icon: BarChart3 },
  { id: 'gauge', name: 'Gauge', icon: Gauge },
  { id: 'heatmap', name: 'Heatmap', icon: Calendar },
];

const COLOR_SCHEMES = [
  { id: 'blue', name: 'Blue Surge', stops: ['#60a5fa', '#3b82f6', '#1d4ed8'], ring: 'rgba(59,130,246,0.4)' },
  { id: 'green', name: 'Emerald Grid', stops: ['#34d399', '#10b981', '#047857'], ring: 'rgba(16,185,129,0.35)' },
  { id: 'red', name: 'Crimson Alert', stops: ['#fb7185', '#ef4444', '#b91c1c'], ring: 'rgba(239,68,68,0.32)' },
  { id: 'amber', name: 'Amber Pulse', stops: ['#fcd34d', '#f59e0b', '#b45309'], ring: 'rgba(245,158,11,0.32)' },
  { id: 'purple', name: 'Violet Neon', stops: ['#c084fc', '#a855f7', '#6d28d9'], ring: 'rgba(139,92,246,0.32)' },
  { id: 'cyan', name: 'Cyan Flux', stops: ['#22d3ee', '#06b6d4', '#0e7490'], ring: 'rgba(6,182,212,0.32)' },
  { id: 'indigo', name: 'Indigo Night', stops: ['#a5b4fc', '#6366f1', '#4338ca'], ring: 'rgba(99,102,241,0.32)' },
  { id: 'pink', name: 'Pink Pulse', stops: ['#f9a8d4', '#ec4899', '#be185d'], ring: 'rgba(236,72,153,0.32)' },
];

// === MAIN COMPONENT ===

export function WidgetConfigPanel({
  isOpen,
  onClose,
  config,
  onChange,
  onSave,
  widgetType = 'chart',
}: WidgetConfigPanelProps) {
  const [localConfig, setLocalConfig] = useState<WidgetConfig>(config);
  const [activeTab, setActiveTab] = useState<'time' | 'data' | 'display' | 'advanced'>('time');
  const activeScheme = COLOR_SCHEMES.find((scheme) => scheme.id === localConfig.colorScheme) || COLOR_SCHEMES[0];
  const tabAccentStyle = {
    ['--tab-accent' as string]: activeScheme.stops[1],
    ['--tab-accent-strong' as string]: activeScheme.stops[2],
    ['--tab-accent-soft' as string]: `${activeScheme.stops[0]}33`,
  } as React.CSSProperties;

  const handleChange = (updates: Partial<WidgetConfig>) => {
    const newConfig = { ...localConfig, ...updates };
    setLocalConfig(newConfig);
    onChange(newConfig);
  };

  const handleSave = () => {
    onSave(localConfig);
    onClose();
  };

  const handleReset = () => {
    setLocalConfig(config);
  };

  const tabs = [
    { id: 'time' as const, label: 'Time & Refresh', icon: Clock },
    { id: 'data' as const, label: 'Data Source', icon: Database },
    { id: 'display' as const, label: 'Display', icon: Palette },
    { id: 'advanced' as const, label: 'Advanced', icon: Settings },
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-[rgba(0,0,0,0.6)] backdrop-blur-sm"
            onClick={onClose}
          />

          {/* Panel */}
          <motion.div
            initial={{ opacity: 0, x: 400 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 400 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            className="fixed right-0 top-0 bottom-0 z-50 w-full max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <Card className="h-full flex flex-col bg-background/95 backdrop-blur-xl border-l border-[rgba(255,255,255,0.1)] rounded-none">
              {/* Header */}
              <div className="flex items-center justify-between p-6 border-b border-[rgba(255,255,255,0.1)]">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-[rgba(6,182,212,0.2)]">
                    <Settings className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold">Widget Settings</h2>
                    <p className="text-sm text-muted-foreground">Customize widget behavior</p>
                  </div>
                </div>
                <Button variant="ghost" size="icon" onClick={onClose}>
                  <X className="w-5 h-5" />
                </Button>
              </div>

              {/* Tabs */}
              <div className="flex border-b border-[rgba(255,255,255,0.1)] px-2 bg-[rgba(0,0,0,0.2)]" style={tabAccentStyle}>
                {tabs.map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={cn(
                      'flex items-center gap-2 px-4 py-3 text-sm font-medium transition-all relative rounded-t-lg',
                      activeTab === tab.id
                        ? 'text-white bg-[rgba(255,255,255,0.05)] shadow-[0_12px_32px_-24px_var(--tab-accent)] border border-[rgba(255,255,255,0.05)]'
                        : 'text-muted-foreground hover:text-foreground hover:bg-[rgba(255,255,255,0.05)]'
                    )}
                  >
                    <tab.icon className="w-4 h-4" />
                    <span>{tab.label}</span>
                    {activeTab === tab.id && (
                      <motion.div
                        layoutId="activeTab"
                        className="absolute bottom-0 left-0 right-0 h-0.5"
                        style={{ background: 'linear-gradient(90deg, var(--tab-accent), var(--tab-accent-strong))' }}
                        transition={{ type: "spring", stiffness: 380, damping: 30 }}
                      />
                    )}
                  </button>
                ))}
              </div>

              {/* Content */}
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {activeTab === 'time' && (
                  <TimeSettings
                    timeRange={localConfig.timeRange}
                    refreshInterval={localConfig.refreshInterval}
                    scope={localConfig.scope}
                    onChange={handleChange}
                  />
                )}

                {activeTab === 'data' && (
                  <DataSettings
                    dataSource={localConfig.dataSource}
                    onChange={handleChange}
                  />
                )}

                {activeTab === 'display' && (
                  <DisplaySettings
                    chartType={localConfig.chartType}
                    colorScheme={localConfig.colorScheme}
                    showLegend={localConfig.showLegend}
                    showGrid={localConfig.showGrid}
                    title={localConfig.title}
                    widgetType={widgetType}
                    onChange={handleChange}
                  />
                )}

                {activeTab === 'advanced' && (
                  <AdvancedSettings
                    height={localConfig.height}
                    customParams={localConfig.customParams}
                    onChange={handleChange}
                  />
                )}
              </div>

              {/* Footer */}
              <div className="flex items-center justify-between p-6 border-t border-[rgba(255,255,255,0.1)] bg-background/50">
                <Button variant="outline" onClick={handleReset}>
                  Reset
                </Button>
                <div className="flex gap-2">
                  <Button variant="ghost" onClick={onClose}>
                    Cancel
                  </Button>
                  <Button onClick={handleSave} className="gap-2">
                    <Save className="w-4 h-4" />
                    Save Changes
                  </Button>
                </div>
              </div>
            </Card>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

// === TAB COMPONENTS ===

function TimeSettings({
  timeRange,
  refreshInterval,
  scope,
  onChange,
}: {
  timeRange?: TimeRange;
  refreshInterval?: number;
  scope?: { type: 'global' | 'region' | 'building' | 'floor' | 'room' | 'device' | 'site' | 'user'; id?: string; label?: string };
  onChange: (updates: Partial<WidgetConfig>) => void;
}) {
  return (
    <div className="space-y-6">
      {/* Time Range */}
      <div>
        <label className="block text-sm font-semibold mb-3 flex items-center gap-2">
          <Clock className="w-4 h-4 text-primary" />
          Time Range
        </label>
        <p className="text-xs text-muted-foreground mb-3">
          Select the time period for data display
        </p>
        <div className="grid grid-cols-2 gap-2">
          {TIME_RANGES.map((range) => (
            <button
              key={range.value}
              onClick={() => onChange({ timeRange: range })}
              className={cn(
                'px-3 py-2.5 text-sm rounded-lg border transition-all hover:scale-[1.02]',
                timeRange?.value === range.value
                  ? 'bg-[rgba(6,182,212,0.2)] border-primary text-primary shadow-lg shadow-[rgba(6,182,212,0.2)]'
                  : 'bg-[rgba(255,255,255,0.05)] border-[rgba(255,255,255,0.1)] text-muted-foreground hover:bg-[rgba(255,255,255,0.1)] hover:border-[rgba(255,255,255,0.2)]'
              )}
            >
              {range.label}
            </button>
          ))}
        </div>
      </div>

      {/* Refresh Interval */}
      <div>
        <label className="block text-sm font-semibold mb-3 flex items-center gap-2">
          <RefreshCw className="w-4 h-4 text-primary" />
          Auto Refresh
        </label>
        <p className="text-xs text-muted-foreground mb-3">
          Automatically update widget data at selected interval
        </p>
        <div className="grid grid-cols-2 gap-2">
          {REFRESH_INTERVALS.map((interval) => (
            <button
              key={interval.value}
              onClick={() => onChange({ refreshInterval: interval.value })}
              className={cn(
                'px-3 py-2.5 text-sm rounded-lg border transition-all flex items-center justify-center gap-2 hover:scale-[1.02]',
                refreshInterval === interval.value
                  ? 'bg-[rgba(6,182,212,0.2)] border-primary text-primary shadow-lg shadow-[rgba(6,182,212,0.2)]'
                  : 'bg-[rgba(255,255,255,0.05)] border-[rgba(255,255,255,0.1)] text-muted-foreground hover:bg-[rgba(255,255,255,0.1)] hover:border-[rgba(255,255,255,0.2)]'
              )}
            >
              {interval.value > 0 && <RefreshCw className="w-3 h-3" />}
              {interval.label}
            </button>
          ))}
        </div>
      </div>

      {/* Scope */}
      <div>
        <label className="block text-sm font-semibold mb-3 flex items-center gap-2">
          <Filter className="w-4 h-4 text-primary" />
          Scope Context
        </label>
        <p className="text-xs text-muted-foreground mb-3">
          Limit widget data to a specific scope for precise analysis
        </p>
        <div className="grid grid-cols-2 gap-2">
          {SCOPE_TYPES.map((scopeType) => (
            <button
              key={scopeType.id}
              onClick={() => onChange({ scope: { type: scopeType.id as ScopeType, id: scope?.id, label: scope?.label } })}
              className={cn(
                'px-3 py-2.5 text-sm rounded-lg border transition-all flex items-center justify-center gap-2 hover:scale-[1.02]',
                scope?.type === scopeType.id
                  ? 'bg-[rgba(6,182,212,0.2)] border-primary text-primary shadow-lg shadow-[rgba(6,182,212,0.2)]'
                  : 'bg-[rgba(255,255,255,0.05)] border-[rgba(255,255,255,0.1)] text-muted-foreground hover:bg-[rgba(255,255,255,0.1)] hover:border-[rgba(255,255,255,0.2)]'
              )}
            >
              {scopeType.label}
            </button>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <input
            type="text"
            value={scope?.label || ''}
            onChange={(e) => onChange({ scope: { type: scope?.type || 'global', label: e.target.value, id: scope?.id } })}
            placeholder="Scope label (e.g., NOC Jakarta)"
            className="w-full px-3 py-2 rounded-lg bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] text-xs focus:outline-none focus:ring-2 focus:ring-[rgba(6,182,212,0.5)]"
          />
          <input
            type="text"
            value={scope?.id || ''}
            onChange={(e) => onChange({ scope: { type: scope?.type || 'global', label: scope?.label, id: e.target.value } })}
            placeholder="Scope ID (optional)"
            className="w-full px-3 py-2 rounded-lg bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] text-xs focus:outline-none focus:ring-2 focus:ring-[rgba(6,182,212,0.5)]"
          />
        </div>
      </div>
    </div>
  );
}

function DataSettings({
  dataSource,
  onChange,
}: {
  dataSource?: DataSource;
  onChange: (updates: Partial<WidgetConfig>) => void;
}) {
  const grafanaParams = (dataSource as { params?: Record<string, unknown> } | undefined)?.params || {};
  const parseVariables = (raw: string) => {
    const lines = raw.split("\n").map((line) => line.trim()).filter(Boolean);
    const vars: Record<string, string> = {};
    lines.forEach((line) => {
      const [key, ...rest] = line.split("=");
      if (key && rest.length > 0) {
        vars[key.trim()] = rest.join("=").trim();
      }
    });
    return vars;
  };
  const stringifyVariables = (vars?: Record<string, unknown>) => {
    if (!vars) return '';
    return Object.entries(vars)
      .map(([key, value]) => `${key}=${String(value)}`)
      .join("\n");
  };

  return (
    <div className="space-y-6">
      {/* Data Source */}
      <div>
        <label className="block text-sm font-semibold mb-3 flex items-center gap-2">
          <Database className="w-4 h-4 text-primary" />
          Data Source
        </label>
        <p className="text-xs text-muted-foreground mb-3">
          Choose where to fetch widget data
        </p>
        <div className="space-y-2">
          {DATA_SOURCES.map((source) => {
            const Icon = source.icon || Database;
            return (
              <button
                key={source.id}
                onClick={() => onChange({ dataSource: { ...source, params: (dataSource as { params?: Record<string, unknown> } | undefined)?.params } })}
                className={cn(
                  'w-full px-4 py-3 rounded-lg border transition-all flex items-center gap-3 hover:scale-[1.01]',
                  dataSource?.id === source.id
                    ? 'bg-[rgba(6,182,212,0.2)] border-primary shadow-lg shadow-[rgba(6,182,212,0.2)]'
                    : 'bg-[rgba(255,255,255,0.05)] border-[rgba(255,255,255,0.1)] hover:bg-[rgba(255,255,255,0.1)] hover:border-[rgba(255,255,255,0.2)]'
                )}
              >
                <div className={cn(
                  'p-2 rounded-lg',
                  dataSource?.id === source.id ? 'bg-[rgba(6,182,212,0.3)]' : 'bg-[rgba(255,255,255,0.1)]'
                )}>
                  <Icon className="w-5 h-5" />
                </div>
                <div className="flex-1 text-left">
                  <div className="text-sm font-medium">{source.name}</div>
                  <div className="text-xs text-muted-foreground capitalize">{source.provider}</div>
                  {source.description && (
                    <div className="text-[10px] text-muted-foreground/70 mt-1">
                      {source.description}
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {dataSource?.provider === 'grafana' && (
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-semibold mb-2">Grafana URL</label>
            <input
              type="text"
              value={(grafanaParams.grafanaUrl as string) || ''}
              onChange={(e) => onChange({ dataSource: { ...dataSource, params: { ...grafanaParams, grafanaUrl: e.target.value } } })}
              placeholder="https://grafana.example.com"
              className="w-full px-3 py-2 rounded-lg bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] text-xs focus:outline-none focus:ring-2 focus:ring-[rgba(6,182,212,0.5)]"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-sm font-semibold mb-2">Dashboard UID</label>
              <input
                type="text"
                value={(grafanaParams.dashboardUid as string) || ''}
                onChange={(e) => onChange({ dataSource: { ...dataSource, params: { ...grafanaParams, dashboardUid: e.target.value } } })}
                placeholder="network-overview"
                className="w-full px-3 py-2 rounded-lg bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] text-xs focus:outline-none focus:ring-2 focus:ring-[rgba(6,182,212,0.5)]"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-2">Panel ID</label>
              <input
                type="number"
                value={(grafanaParams.panelId as number | undefined) || ''}
                onChange={(e) => onChange({ dataSource: { ...dataSource, params: { ...grafanaParams, panelId: Number(e.target.value) || 0 } } })}
                placeholder="2"
                className="w-full px-3 py-2 rounded-lg bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] text-xs focus:outline-none focus:ring-2 focus:ring-[rgba(6,182,212,0.5)]"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-sm font-semibold mb-2">Org ID (optional)</label>
              <input
                type="number"
                value={(grafanaParams.orgId as number | undefined) || ''}
                onChange={(e) => onChange({ dataSource: { ...dataSource, params: { ...grafanaParams, orgId: Number(e.target.value) || undefined } } })}
                placeholder="1"
                className="w-full px-3 py-2 rounded-lg bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] text-xs focus:outline-none focus:ring-2 focus:ring-[rgba(6,182,212,0.5)]"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-2">Theme</label>
              <select
                value={(grafanaParams.theme as string) || 'dark'}
                onChange={(e) => onChange({ dataSource: { ...dataSource, params: { ...grafanaParams, theme: e.target.value } } })}
                className="w-full px-3 py-2 rounded-lg bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] text-xs focus:outline-none focus:ring-2 focus:ring-[rgba(6,182,212,0.5)]"
              >
                <option value="dark">Dark</option>
                <option value="light">Light</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-sm font-semibold mb-2">Variables (key=value per line)</label>
            <textarea
              value={stringifyVariables(grafanaParams.variables as Record<string, unknown> | undefined)}
              onChange={(e) => onChange({ dataSource: { ...dataSource, params: { ...grafanaParams, variables: parseVariables(e.target.value) } } })}
              placeholder="site=campus-a\ninterface=wan0"
              rows={4}
              className="w-full px-3 py-2 rounded-lg bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] text-xs focus:outline-none focus:ring-2 focus:ring-[rgba(6,182,212,0.5)]"
            />
            <p className="text-[10px] text-muted-foreground mt-2">
              Ensure Grafana <strong>allow_embedding</strong> is enabled and panel sharing is configured.
            </p>
          </div>
        </div>
      )}

      {/* Filters */}
      <div>
        <label className="block text-sm font-semibold mb-3 flex items-center gap-2">
          <Filter className="w-4 h-4 text-primary" />
          Data Filters
        </label>
        <div className="p-4 rounded-lg bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)]">
          <p className="text-sm text-muted-foreground">
            Filter configuration available based on selected data source
          </p>
        </div>
      </div>
    </div>
  );
}

function DisplaySettings({
  chartType,
  colorScheme,
  showLegend,
  showGrid,
  title,
  widgetType,
  onChange,
}: {
  chartType?: ChartType;
  colorScheme?: string;
  showLegend?: boolean;
  showGrid?: boolean;
  title?: string;
  widgetType: string;
  onChange: (updates: Partial<WidgetConfig>) => void;
}) {
  const showChartTypes = widgetType === 'chart';

  return (
    <div className="space-y-6">
      {/* Title */}
      <div>
        <label className="block text-sm font-semibold mb-3 flex items-center gap-2">
          <Palette className="w-4 h-4 text-primary" />
          Widget Title
        </label>
        <input
          type="text"
          value={title || ''}
          onChange={(e) => onChange({ title: e.target.value })}
          placeholder="Enter custom widget title..."
          className="w-full px-4 py-3 rounded-lg bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] text-sm focus:outline-none focus:ring-2 focus:ring-[rgba(6,182,212,0.5)] focus:border-primary transition-all"
        />
      </div>

      {/* Chart Type */}
      {showChartTypes && (
        <div>
          <label className="block text-sm font-semibold mb-3 flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-primary" />
            Chart Type
          </label>
          <div className="grid grid-cols-2 gap-2">
            {CHART_TYPES.map((type) => {
              const Icon = type.icon;
              return (
                <button
                  key={type.id}
                  onClick={() => onChange({ chartType: type })}
                  className={cn(
                    'px-3 py-3 rounded-lg border transition-all flex items-center gap-2 hover:scale-[1.02]',
                    chartType?.id === type.id
                      ? 'bg-[rgba(6,182,212,0.2)] border-primary text-primary shadow-lg shadow-[rgba(6,182,212,0.2)]'
                      : 'bg-[rgba(255,255,255,0.05)] border-[rgba(255,255,255,0.1)] text-muted-foreground hover:bg-[rgba(255,255,255,0.1)] hover:border-[rgba(255,255,255,0.2)]'
                  )}
                >
                  <Icon className="w-4 h-4" />
                  <span className="text-sm font-medium">{type.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Color Scheme */}
      <div>
        <label className="block text-sm font-semibold mb-3 flex items-center gap-2">
          <Palette className="w-4 h-4 text-primary" />
          Color Scheme
        </label>
        <p className="text-xs text-muted-foreground mb-3">
          Choose widget color theme
        </p>
        <div className="grid grid-cols-4 gap-2">
          {COLOR_SCHEMES.map((scheme) => (
            <button
              key={scheme.id}
              onClick={() => onChange({ colorScheme: scheme.id })}
              className={cn(
                'p-3 rounded-lg border transition-all flex flex-col items-center gap-2 hover:scale-105',
                colorScheme === scheme.id
                  ? 'bg-[rgba(6,182,212,0.2)] border-primary shadow-lg'
                  : 'bg-[rgba(255,255,255,0.05)] border-[rgba(255,255,255,0.1)] hover:bg-[rgba(255,255,255,0.1)] hover:border-[rgba(255,255,255,0.2)]'
              )}
              title={scheme.name}
            >
              <div
                className="w-10 h-10 rounded-full shadow-lg border border-[rgba(255,255,255,0.1)]"
                style={{
                  background: `conic-gradient(${scheme.stops[0]}, ${scheme.stops[1]}, ${scheme.stops[2]}, ${scheme.stops[0]})`,
                  boxShadow: colorScheme === scheme.id ? `0 0 0 2px ${scheme.ring}` : undefined,
                }}
              />
              <div className="flex items-center gap-1">
                {scheme.stops.map((stop, idx) => (
                  <span key={idx} className="h-1 w-6 rounded-full" style={{ background: stop }} />
                ))}
              </div>
              <span className="text-xs font-medium text-center leading-tight">{scheme.name}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Display Options */}
      {showChartTypes && (
        <div className="space-y-3">
          <label className="block text-sm font-semibold mb-3">Display Options</label>
          
          <label className="flex items-center gap-3 p-3 rounded-lg bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] cursor-pointer hover:bg-[rgba(255,255,255,0.1)] transition-all hover:scale-[1.01]">
            <input
              type="checkbox"
              checked={showLegend ?? true}
              onChange={(e) => onChange({ showLegend: e.target.checked })}
              className="w-4 h-4 rounded border-[rgba(255,255,255,0.2)] bg-[rgba(255,255,255,0.1)] text-primary focus:ring-2 focus:ring-[rgba(6,182,212,0.5)] accent-primary"
            />
            <span className="text-sm font-medium">Show Legend</span>
          </label>

          <label className="flex items-center gap-3 p-3 rounded-lg bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] cursor-pointer hover:bg-[rgba(255,255,255,0.1)] transition-all hover:scale-[1.01]">
            <input
              type="checkbox"
              checked={showGrid ?? true}
              onChange={(e) => onChange({ showGrid: e.target.checked })}
              className="w-4 h-4 rounded border-[rgba(255,255,255,0.2)] bg-[rgba(255,255,255,0.1)] text-primary focus:ring-2 focus:ring-[rgba(6,182,212,0.5)] accent-primary"
            />
            <span className="text-sm font-medium">Show Grid Lines</span>
          </label>
        </div>
      )}
    </div>
  );
}

function AdvancedSettings({
  height,
  customParams,
  onChange,
}: {
  height?: number;
  customParams?: Record<string, unknown>;
  onChange: (updates: Partial<WidgetConfig>) => void;
}) {
  return (
    <div className="space-y-6">
      {/* Height */}
      <div>
        <label className="block text-sm font-medium mb-3">Widget Height (px)</label>
        <input
          type="number"
          value={height || 300}
          onChange={(e) => onChange({ height: parseInt(e.target.value) || 300 })}
          min={200}
          max={800}
          step={50}
          className="w-full px-4 py-2 rounded-lg bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] text-sm focus:outline-none focus:ring-2 focus:ring-[rgba(6,182,212,0.5)]"
        />
      </div>

      {/* Custom Parameters */}
      <div>
        <label className="block text-sm font-medium mb-3">Custom Parameters</label>
        <div className="p-4 rounded-lg bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)]">
          <p className="text-sm text-muted-foreground mb-3">
            Advanced widget-specific parameters
          </p>
          <textarea
            value={JSON.stringify(customParams || {}, null, 2)}
            onChange={(e) => {
              try {
                const parsed = JSON.parse(e.target.value);
                onChange({ customParams: parsed });
              } catch {
                // Invalid JSON, don't update
              }
            }}
            rows={6}
            placeholder='{"key": "value"}'
            className="w-full px-3 py-2 rounded bg-[rgba(0,0,0,0.2)] border border-[rgba(255,255,255,0.1)] text-xs font-mono focus:outline-none focus:ring-2 focus:ring-[rgba(6,182,212,0.5)]"
          />
        </div>
      </div>
    </div>
  );
}
