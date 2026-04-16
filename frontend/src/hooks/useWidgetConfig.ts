/**
 * Widget Configuration Hook - CNIAP v2
 * 
 * Custom hook for managing widget configuration state
 * Integrates with localStorage for persistence
 */

'use client';

import { useState, useCallback, useEffect } from 'react';
import type { WidgetConfig } from '@/components/widgets/config/WidgetConfigPanel';

const STORAGE_KEY_PREFIX = 'cniap-widget-config-';

export interface UseWidgetConfigOptions {
  widgetId: string;
  defaultConfig?: WidgetConfig;
  onConfigChange?: (config: WidgetConfig) => void;
}

export function useWidgetConfig({
  widgetId,
  defaultConfig = {},
  onConfigChange,
}: UseWidgetConfigOptions) {
  const [config, setConfig] = useState<WidgetConfig>(() => {
    if (typeof window === 'undefined') return defaultConfig;
    try {
      const stored = localStorage.getItem(`${STORAGE_KEY_PREFIX}${widgetId}`);
      if (stored) {
        const parsedConfig = JSON.parse(stored) as WidgetConfig;
        return { ...defaultConfig, ...parsedConfig };
      }
    } catch (error) {
      console.error('Failed to load widget config:', error);
    }
    return defaultConfig;
  });
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  // Save config to localStorage
  const saveConfig = useCallback((newConfig: WidgetConfig) => {
    if (typeof window === 'undefined') return;

    try {
      localStorage.setItem(`${STORAGE_KEY_PREFIX}${widgetId}`, JSON.stringify(newConfig));
      setConfig(newConfig);
      setHasUnsavedChanges(false);
      onConfigChange?.(newConfig);
    } catch (error) {
      console.error('Failed to save widget config:', error);
    }
  }, [widgetId, onConfigChange]);

  // Handle config change (temporary, not saved yet)
  const handleConfigChange = useCallback((newConfig: WidgetConfig) => {
    setConfig(newConfig);
    setHasUnsavedChanges(true);
  }, []);

  // Open config panel
  const openConfig = useCallback(() => {
    setIsConfigOpen(true);
  }, []);

  // Close config panel
  const closeConfig = useCallback(() => {
    setIsConfigOpen(false);
    setHasUnsavedChanges(false);
  }, []);

  // Reset to default
  const resetConfig = useCallback(() => {
    setConfig(defaultConfig);
    setHasUnsavedChanges(false);
    if (typeof window !== 'undefined') {
      localStorage.removeItem(`${STORAGE_KEY_PREFIX}${widgetId}`);
    }
  }, [widgetId, defaultConfig]);

  // Export config as JSON
  const exportConfig = useCallback(() => {
    const dataStr = JSON.stringify(config, null, 2);
    const dataUri = 'data:application/json;charset=utf-8,' + encodeURIComponent(dataStr);
    
    const exportFileDefaultName = `widget-${widgetId}-config.json`;
    
    const linkElement = document.createElement('a');
    linkElement.setAttribute('href', dataUri);
    linkElement.setAttribute('download', exportFileDefaultName);
    linkElement.click();
  }, [config, widgetId]);

  // Import config from JSON
  const importConfig = useCallback((jsonString: string) => {
    try {
      const importedConfig = JSON.parse(jsonString);
      saveConfig(importedConfig);
    } catch (error) {
      console.error('Failed to import config:', error);
      throw new Error('Invalid configuration format');
    }
  }, [saveConfig]);

  return {
    config,
    setConfig: handleConfigChange,
    saveConfig,
    resetConfig,
    isConfigOpen,
    openConfig,
    closeConfig,
    hasUnsavedChanges,
    exportConfig,
    importConfig,
  };
}

/**
 * Hook for managing widget refresh based on configuration
 */
export function useWidgetRefresh(
  refreshInterval: number | undefined,
  onRefresh: () => void
) {
  useEffect(() => {
    if (!refreshInterval || refreshInterval === 0) return;

    const interval = setInterval(onRefresh, refreshInterval * 1000);
    
    return () => clearInterval(interval);
  }, [refreshInterval, onRefresh]);
}

/**
 * Hook for managing time range queries
 */
export function useTimeRange(timeRange: { value: string; duration: number } | undefined) {
  const getTimeRange = useCallback(() => {
    if (!timeRange) {
      return {
        from: new Date(Date.now() - 3600000).toISOString(), // Default: 1 hour ago
        to: new Date().toISOString(),
      };
    }

    const now = Date.now();
    const from = new Date(now - timeRange.duration * 1000).toISOString();
    const to = new Date(now).toISOString();

    return { from, to };
  }, [timeRange]);

  return getTimeRange();
}
