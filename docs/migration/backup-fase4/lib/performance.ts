/**
 * Performance Monitoring Utilities - CNIAP v2
 * 
 * React hooks and utilities for monitoring widget performance
 */

import { useEffect, useRef, useCallback } from 'react';

declare global {
  interface Window {
    __cniap_performance__?: {
      logRenderReport: () => void;
      logFetchReport: () => void;
      logCompleteReport: () => void;
      reset: () => void;
      getRenderMetrics: () => RenderMetrics[];
      getFetchMetrics: () => FetchMetrics[];
    };
  }
}

// === RENDER PERFORMANCE TRACKING ===

interface RenderMetrics {
  componentName: string;
  renderCount: number;
  renderTime: number;
  lastRenderTimestamp: number;
}

const renderMetrics = new Map<string, RenderMetrics>();

/**
 * Track render count and timing for a component
 * Useful for identifying components that re-render too frequently
 * 
 * @example
 * function MyWidget() {
 *   useRenderTracking('MyWidget');
 *   return <div>...</div>;
 * }
 */
export function useRenderTracking(componentName: string, enabled = true) {
  const renderCount = useRef(0);
  const startTime = useRef(0);

  useEffect(() => {
    if (!enabled) return;
    if (startTime.current === 0) {
      startTime.current = performance.now();
    }

    const endTime = performance.now();
    const renderTime = endTime - startTime.current;
    renderCount.current++;

    const metrics: RenderMetrics = {
      componentName,
      renderCount: renderCount.current,
      renderTime,
      lastRenderTimestamp: endTime,
    };

    renderMetrics.set(componentName, metrics);

    // Log excessive re-renders in development
    if (process.env.NODE_ENV === 'development' && renderCount.current > 50) {
      console.warn(
        `⚠️ ${componentName} has rendered ${renderCount.current} times. Consider optimization.`
      );
    }

    // Log slow renders in development
    if (process.env.NODE_ENV === 'development' && renderTime > 16) {
      console.warn(
        `🐌 ${componentName} took ${renderTime.toFixed(2)}ms to render (target: <16ms for 60fps)`
      );
    }

    // Reset start time for next render
    startTime.current = performance.now();
  }, [componentName, enabled]);
}

/**
 * Get render metrics for all tracked components
 */
export function getRenderMetrics(): RenderMetrics[] {
  return Array.from(renderMetrics.values());
}

/**
 * Log performance report to console
 */
export function logPerformanceReport() {
  const metrics = getRenderMetrics();
  console.info('📊 Widget Performance Report', metrics);
}

// === EXPENSIVE COMPUTATION TRACKING ===

/**
 * Measure time spent in expensive computations
 * 
 * @example
 * const processData = useMeasuredCallback((data) => {
 *   // expensive processing
 *   return result;
 * }, 'processData');
 */
export function useMeasuredCallback<T extends (...args: unknown[]) => unknown>(
  callback: T,
  label: string
): T {
  const measured = useCallback(
    (...args: Parameters<T>) => {
      const start = performance.now();
      const result = callback(...args);
      const duration = performance.now() - start;

      if (process.env.NODE_ENV === 'development' && duration > 10) {
        console.info(`⏱️ ${label} took ${duration.toFixed(2)}ms`);
      }

      return result;
    },
    [callback, label]
  );

  return measured as T;
}

// === MEMORY MONITORING ===

/**
 * Monitor component memory footprint
 * Logs warnings if component seems to be leaking memory
 */
export function useMemoryMonitor(componentName: string, enabled = true) {
  const mountTime = useRef(0);
  const initialMemory = useRef<number>(0);

  useEffect(() => {
    if (!enabled || typeof performance === 'undefined' || !('memory' in performance)) {
      return;
    }

    const perfWithMemory = performance as Performance & {
      memory?: { usedJSHeapSize?: number };
    };

    const mountedAt = Date.now();
    mountTime.current = mountedAt;
    initialMemory.current = perfWithMemory.memory?.usedJSHeapSize || 0;

    return () => {
      const lifetime = Date.now() - mountedAt;
      const currentMemory = perfWithMemory.memory?.usedJSHeapSize || 0;
      const memoryDelta = currentMemory - initialMemory.current;

      // Log if component used more than 10MB during its lifetime
      if (
        process.env.NODE_ENV === 'development' &&
        memoryDelta > 10 * 1024 * 1024
      ) {
        console.warn(
          `🧠 ${componentName} used ${(memoryDelta / 1024 / 1024).toFixed(2)}MB during ${(lifetime / 1000).toFixed(1)}s lifetime`
        );
      }
    };
  }, [componentName, enabled]);
}

// === WIDGET DATA FETCH TIMING ===

interface FetchMetrics {
  widgetId: string;
  fetchCount: number;
  avgFetchTime: number;
  lastFetchTime: number;
  errors: number;
}

const fetchMetrics = new Map<string, FetchMetrics>();

/**
 * Track data fetch performance for widgets
 * 
 * @example
 * const { trackFetchStart, trackFetchEnd, trackFetchError } = useFetchTracking('widget-123');
 * 
 * async function fetchData() {
 *   trackFetchStart();
 *   try {
 *     const data = await api.get('/data');
 *     trackFetchEnd();
 *     return data;
 *   } catch (error) {
 *     trackFetchError();
 *     throw error;
 *   }
 * }
 */
export function useFetchTracking(widgetId: string) {
  const fetchStartTime = useRef<number>(0);

  const trackFetchStart = useCallback(() => {
    fetchStartTime.current = performance.now();
  }, []);

  const trackFetchEnd = useCallback(() => {
    const duration = performance.now() - fetchStartTime.current;

    const current = fetchMetrics.get(widgetId) || {
      widgetId,
      fetchCount: 0,
      avgFetchTime: 0,
      lastFetchTime: 0,
      errors: 0,
    };

    const newCount = current.fetchCount + 1;
    const newAvg =
      (current.avgFetchTime * current.fetchCount + duration) / newCount;

    fetchMetrics.set(widgetId, {
      ...current,
      fetchCount: newCount,
      avgFetchTime: newAvg,
      lastFetchTime: duration,
    });

    if (process.env.NODE_ENV === 'development' && duration > 1000) {
      console.warn(
        `🐌 ${widgetId} fetch took ${duration.toFixed(0)}ms (target: <1000ms)`
      );
    }
  }, [widgetId]);

  const trackFetchError = useCallback(() => {
    const current = fetchMetrics.get(widgetId) || {
      widgetId,
      fetchCount: 0,
      avgFetchTime: 0,
      lastFetchTime: 0,
      errors: 0,
    };

    fetchMetrics.set(widgetId, {
      ...current,
      errors: current.errors + 1,
    });
  }, [widgetId]);

  return { trackFetchStart, trackFetchEnd, trackFetchError };
}

/**
 * Get fetch metrics for all widgets
 */
export function getFetchMetrics(): FetchMetrics[] {
  return Array.from(fetchMetrics.values());
}

/**
 * Log fetch performance report
 */
export function logFetchReport() {
  const metrics = getFetchMetrics();
  console.info('🌐 Widget Fetch Performance Report', metrics);
}

// === EXPORT PERFORMANCE UTILITIES ===

/**
 * Log complete performance report (renders + fetches)
 */
export function logCompletePerformanceReport() {
  logPerformanceReport();
  logFetchReport();
}

/**
 * Reset all performance metrics
 */
export function resetPerformanceMetrics() {
  renderMetrics.clear();
  fetchMetrics.clear();
  console.info('✅ Performance metrics reset');
}

// Make performance utilities available globally in development
if (typeof window !== 'undefined' && process.env.NODE_ENV === 'development') {
  window.__cniap_performance__ = {
    logRenderReport: logPerformanceReport,
    logFetchReport,
    logCompleteReport: logCompletePerformanceReport,
    reset: resetPerformanceMetrics,
    getRenderMetrics,
    getFetchMetrics,
  };

  console.info(
    '🔧 Performance utilities available at window.__cniap_performance__'
  );
}
