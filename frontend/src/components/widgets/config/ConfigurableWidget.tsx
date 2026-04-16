/**
 * Configurable Widget Wrapper - CNIAP v2
 * 
 * Higher-order component that adds configuration capabilities to any widget
 * Optimized with useMemo to prevent unnecessary re-renders
 */

'use client';

import React, { useMemo, useCallback } from 'react';
import { Settings } from 'lucide-react';
import { BaseWidget } from '@/components/widgets/base/BaseWidget';
import { WidgetConfigPanel, type WidgetConfig as PanelWidgetConfig } from '@/components/widgets/config/WidgetConfigPanel';
import { useWidgetConfig, useWidgetRefresh } from '@/hooks/useWidgetConfig';
import type { BaseWidgetProps, WidgetState, WidgetConfig as BaseWidgetConfig, WidgetContext } from '@/types/widget-base';
import { Button } from '@/components/ui/Button';

export interface ConfigurableWidgetProps extends BaseWidgetProps {
  widgetId: string;
  widgetType?: 'kpi' | 'chart' | 'list' | 'map' | 'table';
  defaultConfig?: PanelWidgetConfig;
  onConfigChange?: (config: PanelWidgetConfig) => void;
  children: (config: PanelWidgetConfig, state: WidgetState) => React.ReactNode;
  onRefresh?: () => void;
  state: WidgetState;
}

export function ConfigurableWidget({
  widgetId,
  widgetType = 'chart',
  title,
  config: widgetConfig = {},
  defaultConfig = {},
  onConfigChange,
  children,
  onRefresh,
  state,
  ...baseWidgetProps
}: ConfigurableWidgetProps) {
  const {
    config,
    setConfig,
    saveConfig,
    isConfigOpen,
    openConfig,
    closeConfig,
  } = useWidgetConfig({
    widgetId,
    defaultConfig: {
      ...defaultConfig,
      title: title,
    },
    onConfigChange,
  });

  // Auto refresh based on configuration
  useWidgetRefresh(config.refreshInterval, () => {
    onRefresh?.();
  });

  // Memoize handlers to prevent re-creation on every render
  const handleConfigSave = useCallback(
    (newConfig: PanelWidgetConfig) => {
      saveConfig(newConfig);
      onRefresh?.(); // Refresh data with new config
    },
    [saveConfig, onRefresh]
  );

  // Memoize widget config to prevent unnecessary re-renders
  const normalizeColorScheme = (value?: string): BaseWidgetConfig['colorScheme'] | undefined => {
    const allowed: NonNullable<BaseWidgetConfig['colorScheme']>[] = [
      'blue',
      'green',
      'red',
      'amber',
      'purple',
      'cyan',
      'indigo',
      'pink',
      'neutral',
      'primary',
      'accent',
      'success',
      'warning',
      'danger',
    ];
    return allowed.includes(value as NonNullable<BaseWidgetConfig['colorScheme']>)
      ? (value as BaseWidgetConfig['colorScheme'])
      : undefined;
  };

  const normalizeDataSource = (
    source?: PanelWidgetConfig['dataSource'] | BaseWidgetConfig['dataSource']
  ): BaseWidgetConfig['dataSource'] | undefined => {
    if (!source) return undefined;
    if (typeof source === 'object' && source !== null && 'provider' in source) {
      const normalized = source as { provider: string; params?: Record<string, unknown>; endpoint?: string };
      return {
        provider: normalized.provider as NonNullable<BaseWidgetConfig['dataSource']>['provider'],
        params: normalized.params,
        endpoint: normalized.endpoint,
      };
    }
    return source;
  };

  const widgetConfigMemo = useMemo<BaseWidgetConfig>(
    () => ({
      ...widgetConfig,
      ...config,
      height: config.height ?? widgetConfig.height,
      colorScheme: normalizeColorScheme(config.colorScheme ?? widgetConfig.colorScheme),
      dataSource: normalizeDataSource(config.dataSource || widgetConfig.dataSource),
    }),
    [widgetConfig, config]
  );

  const timeContext = useMemo<WidgetContext['timeContext'] | undefined>(() => {
    if (!config.timeRange) return undefined;
    const allowedPresets: NonNullable<WidgetContext['timeContext']>['preset'][] = [
      '10s',
      '5m',
      '15m',
      '30m',
      '1h',
      '3h',
      '6h',
      '12h',
      '24h',
      '7d',
      '30d',
    ];
    const value = config.timeRange.value as NonNullable<WidgetContext['timeContext']>['preset'];
    if (allowedPresets.includes(value)) {
      return { preset: value, mode: 'CUSTOM' };
    }
    return { mode: 'CUSTOM' };
  }, [config.timeRange]);

  // Memoize action button to prevent re-creation
  const actionButton = useMemo(
    () => (
      <Button
        variant="ghost"
        size="icon"
        onClick={openConfig}
        className="w-8 h-8"
        title="Widget Settings"
      >
        <Settings className="w-4 h-4" />
      </Button>
    ),
    [openConfig]
  );

  // Memoize children to prevent unnecessary re-renders if config/state unchanged
  const renderedChildren = useMemo(
    () => children(config, state),
    [children, config, state]
  );

  return (
    <>
      <BaseWidget
        title={config.title || title}
        config={widgetConfigMemo}
        state={state}
        onRefresh={onRefresh}
        onConfigure={openConfig}
        action={actionButton}
        context={{
          timeContext,
          scope: config.scope
            ? { type: config.scope.type, id: config.scope.id }
            : undefined,
        }}
        {...baseWidgetProps}
      >
        {renderedChildren}
      </BaseWidget>

      <WidgetConfigPanel
        isOpen={isConfigOpen}
        onClose={closeConfig}
        config={config}
        onChange={setConfig}
        onSave={handleConfigSave}
        widgetType={widgetType}
      />
    </>
  );
}

/**
 * Example usage:
 * 
 * <ConfigurableWidget
 *   widgetId="network-traffic-chart"
 *   widgetType="chart"
 *   title="Network Traffic"
 *   state={widgetState}
 *   onRefresh={fetchData}
 * >
 *   {(config, state) => (
 *     <LineChart
 *       data={data}
 *       colorScheme={config.colorScheme}
 *       showLegend={config.showLegend}
 *       showGrid={config.showGrid}
 *     />
 *   )}
 * </ConfigurableWidget>
 */
