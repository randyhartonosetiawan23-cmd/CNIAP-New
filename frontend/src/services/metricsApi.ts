/**
 * Metrics API Service - CNIAP Frontend
 * Device metrics, aggregations, and performance data
 */

import { apiFetch } from '@/utils/api';

// =============================================================================
// TYPES
// =============================================================================

export interface MetricsSummary {
    total_devices: number;
    active_devices: number;
    total_bandwidth_bps: number;
    peak_bandwidth_bps: number;
    avg_latency_ms: number;
    avg_cpu_percent: number;
    avg_memory_percent: number;
    uptime_percent: number;
}

export interface DeviceMetric {
    device_id: number;
    device_name: string;
    cpu_percent: number;
    memory_percent: number;
    bandwidth_in_bps: number;
    bandwidth_out_bps: number;
    latency_ms: number;
    uptime_seconds: number;
    last_updated: string;
}

export interface MetricAggregate {
    timestamp: string;
    avg_value: number;
    min_value: number;
    max_value: number;
    count: number;
}

export interface PeakSpeed {
    device_id: number;
    device_name: string;
    peak_in_bps: number;
    peak_out_bps: number;
    peak_time: string;
}

export interface TopBandwidthDevice {
    device_id: number;
    device_name: string;
    total_bytes_in: number;
    total_bytes_out: number;
    avg_bandwidth_bps: number;
}

// =============================================================================
// API FUNCTIONS
// =============================================================================

/**
 * Get overall metrics summary
 */
export async function getMetricsSummary(): Promise<MetricsSummary> {
    const response = await apiFetch<{ data: MetricsSummary }>('/metrics/summary');
    return response.data;
}

/**
 * Get metrics aggregates over time
 */
export async function getMetricsAggregates(params?: {
    metric_type?: 'cpu' | 'memory' | 'bandwidth' | 'latency';
    period?: '1h' | '6h' | '24h' | '7d';
    device_id?: number;
}): Promise<MetricAggregate[]> {
    const searchParams = new URLSearchParams();
    if (params?.metric_type) searchParams.set('metric_type', params.metric_type);
    if (params?.period) searchParams.set('period', params.period);
    if (params?.device_id) searchParams.set('device_id', params.device_id.toString());

    const query = searchParams.toString() ? `?${searchParams.toString()}` : '';
    const response = await apiFetch<{ data: MetricAggregate[] }>(`/metrics/aggregates${query}`);
    return response.data;
}

/**
 * Get peak speeds for devices
 */
export async function getPeakSpeeds(params?: {
    period?: '1h' | '6h' | '24h' | '7d';
    limit?: number;
}): Promise<PeakSpeed[]> {
    const searchParams = new URLSearchParams();
    if (params?.period) searchParams.set('period', params.period);
    if (params?.limit) searchParams.set('limit', params.limit.toString());

    const query = searchParams.toString() ? `?${searchParams.toString()}` : '';
    const response = await apiFetch<{ data: PeakSpeed[] }>(`/metrics/peak-speeds${query}`);
    return response.data;
}

/**
 * Get top bandwidth consuming devices
 */
export async function getTopBandwidthDevices(params?: {
    period?: '1h' | '6h' | '24h' | '7d';
    limit?: number;
}): Promise<TopBandwidthDevice[]> {
    const searchParams = new URLSearchParams();
    if (params?.period) searchParams.set('period', params.period);
    if (params?.limit) searchParams.set('limit', params.limit.toString());

    const query = searchParams.toString() ? `?${searchParams.toString()}` : '';
    const response = await apiFetch<{ data: TopBandwidthDevice[] }>(`/metrics/top-bandwidth${query}`);
    return response.data;
}

/**
 * Get current device metrics
 */
export async function getDeviceMetrics(deviceId: number): Promise<DeviceMetric> {
    return apiFetch<DeviceMetric>(`/metrics/devices/${deviceId}`);
}

export const metricsService = {
    getMetricsSummary,
    getMetricsAggregates,
    getPeakSpeeds,
    getTopBandwidthDevices,
    getDeviceMetrics,
};

export default metricsService;
