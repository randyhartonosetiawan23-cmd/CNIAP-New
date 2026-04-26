'use client';

/**
 * [ENTERPRISE] Anomaly Trend Chart - CNIAP Enterprise
 *
 * Features:
 * - Time-series visualization of ML anomalies
 * - Severity breakdown (traffic vs device)
 * - Interactive tooltip with details
 * - Auto-refresh with latest data
 */

import { apiFetch } from '@/lib/api-client';
import { Activity, TrendingDown, TrendingUp } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ErrorCard } from '@/components/ui/ErrorBoundary';
import { Card } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import { Charts } from '@/components/charts/EnhancedCharts';

interface AnomalyDataPoint {
    date: string;
    traffic_anomalies: number;
    device_anomalies: number;
    total: number;
}

interface AnomalyTrendProps {
    days?: number;
    height?: number;
    showLegend?: boolean;
    className?: string;
}

export function AnomalyTrendChart({
    days = 7,
    height = 300,
    showLegend = true,
    className = '',
}: AnomalyTrendProps) {
    const [data, setData] = useState<AnomalyDataPoint[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [noData, setNoData] = useState(false);

    const fetchData = useCallback(async () => {
        try {
            setLoading(true);
            setError(null);
            setNoData(false);

            const response = await apiFetch<AnomalyDataPoint[]>(
                `/analytics/anomaly/trend?days=${days}`
            );

            if (response && response.length > 0) {
                setData(response);
            } else {
                setNoData(true);
                setData([]);
            }
        } catch (err) {
            console.error('Failed to fetch anomaly trend:', err);
            setNoData(true);
            setData([]);
        } finally {
            setLoading(false);
        }
    }, [days]);

    useEffect(() => {
        const initialTimer = setTimeout(() => {
            void fetchData();
        }, 0);
        const interval = setInterval(() => {
            void fetchData();
        }, 60000); // Refresh every minute
        return () => {
            clearTimeout(initialTimer);
            clearInterval(interval);
        };
    }, [fetchData]);

    // Calculate trend
    const trend = data.length >= 2
        ? ((data[data.length - 1]?.total || 0) - (data[0]?.total || 0)) / Math.max(data[0]?.total || 1, 1) * 100
        : 0;

    if (loading) {
        return (
            <Card className={`p-6 ${className}`}>
                <Skeleton className="h-6 w-48 mb-4" />
                <div style={{ height }} className="w-full">
                    <Skeleton className="h-full w-full" />
                </div>
            </Card>
        );
    }

    if (error) {
        return <ErrorCard message={error} onRetry={fetchData} />;
    }

    if (noData || data.length === 0) {
        return (
            <Card className={`p-6 ${className}`}>
                <div className="flex items-center gap-3 mb-6">
                    <div className="p-2 rounded-lg bg-amber-500/10">
                        <Activity className="w-5 h-5 text-amber-400" />
                    </div>
                    <div>
                        <h3 className="text-sm font-semibold text-white">ML Anomaly Trend</h3>
                        <p className="text-xs text-gray-500">Last {days} days</p>
                    </div>
                </div>
                <div style={{ height }} className="flex items-center justify-center border border-[rgba(255,255,255,0.05)] rounded-lg bg-[rgba(255,255,255,0.02)]">
                    <div className="text-center text-gray-500">
                        <Activity className="w-8 h-8 mx-auto mb-2 opacity-[0.3]" />
                        <p className="text-sm">No anomaly data available</p>
                        <p className="text-xs mt-1">ML engine may be initializing</p>
                    </div>
                </div>
            </Card>
        );
    }

    const xAxisLabels = data.map(d => d.date);
    const lineSeries = [
        { name: "Traffic", data: data.map(d => d.traffic_anomalies), areaStyle: true, color: "#f59e0b", smooth: true },
        { name: "Device", data: data.map(d => d.device_anomalies), areaStyle: true, color: "#ef4444", smooth: true }
    ];

    return (
        <Card className={`p-6 ${className}`}>
            {/* Header */}
            <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-amber-500/10">
                        <Activity className="w-5 h-5 text-amber-400" />
                    </div>
                    <div>
                        <h3 className="text-sm font-semibold text-white">
                            ML Anomaly Trend
                        </h3>
                        <p className="text-xs text-gray-500">
                            Last {days} days
                        </p>
                    </div>
                </div>

                {/* Trend Indicator */}
                <div className={`flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium ${trend <= 0
                    ? 'bg-[rgba(16,185,129,0.1)] text-emerald-400'
                    : 'bg-red-500/10 text-red-400'
                    }`}>
                    {trend <= 0 ? (
                        <TrendingDown className="w-3 h-3" />
                    ) : (
                        <TrendingUp className="w-3 h-3" />
                    )}
                    {Math.abs(trend).toFixed(1)}%
                </div>
            </div>

            {/* Chart */}
            <Charts.Line
                xAxis={xAxisLabels}
                data={lineSeries}
                height={height}
                showGrid={true}
                showLegend={showLegend}
            />

            {/* Summary Stats */}
            <div className="grid grid-cols-3 gap-4 mt-6 pt-4 border-t border-[rgba(255,255,255,0.05)]">
                <div className="text-center">
                    <p className="text-2xl font-bold text-amber-400">
                        {data.reduce((sum, d) => sum + d.traffic_anomalies, 0)}
                    </p>
                    <p className="text-xs text-gray-500">Traffic Anomalies</p>
                </div>
                <div className="text-center">
                    <p className="text-2xl font-bold text-red-400">
                        {data.reduce((sum, d) => sum + d.device_anomalies, 0)}
                    </p>
                    <p className="text-xs text-gray-500">Device Anomalies</p>
                </div>
                <div className="text-center">
                    <p className="text-2xl font-bold text-white">
                        {data.reduce((sum, d) => sum + d.total, 0)}
                    </p>
                    <p className="text-xs text-gray-500">Total</p>
                </div>
            </div>
        </Card>
    );
}

export default AnomalyTrendChart;
