'use client';

/**
 * [ENTERPRISE] Zabbix Graph Widget - Campus NMS
 */

import { useState, useEffect, useCallback } from 'react';
import { apiFetch } from '@/utils/api';
import { EnterpriseWidgetWrapper } from '@/components/dashboard/core/EnterpriseWidgetWrapper';
import type { EnterpriseWidgetProps, OperationalState } from '@/types/widget-enterprise';
import {
    LineChart,
    Line,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
} from 'recharts';

interface GraphDataPoint {
    clock: string;
    value: string;
}

const PERIOD_SECONDS = {
    '1h': 3600,
    '6h': 21600,
    '24h': 86400,
    '7d': 604800,
    '30d': 2592000
} as const;

interface StandaloneZabbixGraphProps {
    title?: string;
    itemKey?: string;
    color?: string;
    height?: number;
}

type CombinedZabbixGraphProps = Partial<EnterpriseWidgetProps> & StandaloneZabbixGraphProps;

export function ZabbixGraphWidget({
    definition,
    context,
    onInteraction,
    title: propTitle,
    itemKey: propItemKey,
    color: propColor,
    height: _propHeight
}: CombinedZabbixGraphProps) {
    // Normalize Props
    const title = definition?.title || propTitle || "Zabbix Metric";
    const visual_config = definition?.visual_config || { color_scheme: 'primary' };

    // Extract Zabbix specific config from params or props
    const hostId = (definition?.data_source?.params?.hostId as string) || undefined;
    const itemKey = (definition?.data_source?.params?.itemKey as string) || propItemKey || 'system.cpu.util';

    // Safe Context
    const safeContext = context || { timeContext: { preset: '1h' }, refreshInterval: 60 };

    const [state, setState] = useState<OperationalState>('LOADING');
    const [data, setData] = useState<{ time: string; value: number }[]>([]);
    const [lastUpdated, setLastUpdated] = useState<Date | undefined>(undefined);
    const [metrics, setMetrics] = useState({ current: 0, avg: 0, max: 0 });

    const [prevContext, setPrevContext] = useState({ preset: safeContext.timeContext?.preset, hostId });

    if (prevContext.preset !== safeContext.timeContext?.preset || prevContext.hostId !== hostId) {
        setPrevContext({ preset: safeContext.timeContext?.preset, hostId });
        setState('LOADING');
    }

    const fetchData = useCallback(async () => {
        try {
            // Map context.timeContext to Zabbix period
            // Fallback to 1h if timeRange is not supported by Zabbix mapping
            const preset = safeContext.timeContext?.preset || '1h';
            const periodKey = preset as keyof typeof PERIOD_SECONDS;
            const periodSeconds = PERIOD_SECONDS[periodKey] || 3600;

            setState(prev => prev === 'ERROR' ? 'LOADING' : prev);

            if (hostId) {
                // Fetch from actual Zabbix API
                const url = `/zabbix/hosts/${hostId}/graph?item_key=${encodeURIComponent(itemKey)}&period=${periodSeconds}`;
                const response = await apiFetch<{ data: GraphDataPoint[] }>(url);

                if (response?.data && response.data.length > 0) {
                    const formatted = response.data.map(d => ({
                        time: new Date(parseInt(d.clock) * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                        value: parseFloat(d.value),
                    }));

                    setData(formatted);

                    // Calc stats
                    const values = formatted.map(d => d.value);
                    setMetrics({
                        current: values[values.length - 1],
                        avg: values.reduce((a, b) => a + b, 0) / values.length,
                        max: Math.max(...values)
                    });

                    setLastUpdated(new Date());
                    setState('IDLE');
                } else {
                    setState('EMPTY');
                }
            } else {
                // [DEMO MODE] If no hostId provided
                setData(generateDemoData());
                setMetrics({ current: 45.2, avg: 32.1, max: 88.5 });
                setLastUpdated(new Date());
                setState('IDLE');
            }
        } catch (err) {
            console.error('Failed to fetch Zabbix graph:', err);
            setState('ERROR');
        }
    }, [hostId, itemKey, safeContext.timeContext]);

    useEffect(() => {
        // No need for initial fetchData call if state is already set to LOADING via render-time adjustment
        // But we need it for refreshes if state is IDLE
        if (state === 'IDLE') {
            setTimeout(fetchData, 0);
        }
        const refreshSec = safeContext.refreshInterval || 60;
        if (refreshSec > 0) {
            const interval = setInterval(fetchData, refreshSec * 1000);
            return () => clearInterval(interval);
        }
    }, [fetchData, safeContext.refreshInterval, state]);

    const handleRetry = () => {
        setState('LOADING');
        fetchData();
    };

    const handleClick = () => {
        if (onInteraction && state === 'IDLE' && hostId) {
            onInteraction({
                type: 'OPEN_MODAL',
                payload: { hostId, itemKey }, // Could open detailed Zabbix view
                label: `Analyze ${title}`
            });
        }
    };

    // Safety check for color - priority: prop -> visual_config -> default
    const color = propColor || (visual_config.color_scheme === 'primary' ? 'var(--color-primary)' : 'var(--color-accent)');

    return (
        <EnterpriseWidgetWrapper
            state={state}
            title={title}
            lastUpdated={lastUpdated}
            onRetry={handleRetry}
            className="cursor-pointer hover:border-indigo-500/20"
        >
            <div className="flex flex-col h-full" onClick={handleClick}>

                {/* Chart Area */}
                <div className="flex-1 w-full min-h-0">
                    <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={data} margin={{ top: 5, right: 5, left: -20, bottom: 5 }}>
                            <defs>
                                <linearGradient id={`gradient-${title}`} x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor={color} stopOpacity={0.3} />
                                    <stop offset="95%" stopColor={color} stopOpacity={0} />
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                            <XAxis
                                dataKey="time"
                                stroke="rgba(255,255,255,0.2)"
                                tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 9 }}
                                tickLine={false}
                                axisLine={false}
                                interval="preserveStartEnd"
                                minTickGap={30}
                            />
                            <YAxis
                                stroke="rgba(255,255,255,0.2)"
                                tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 9 }}
                                tickLine={false}
                                axisLine={false}
                                domain={[0, 'auto']}
                            />
                            <Tooltip
                                contentStyle={{
                                    backgroundColor: 'rgba(10, 10, 18, 0.95)',
                                    border: '1px solid rgba(255,255,255,0.1)',
                                    borderRadius: '8px',
                                    boxShadow: '0 4px 20px rgba(0,0,0,0.3)',
                                    fontSize: '11px'
                                }}
                                labelStyle={{ color: 'white' }}
                                itemStyle={{ color: 'rgba(255,255,255,0.7)' }}
                                formatter={(value: number | undefined) => [
                                    typeof value === 'number' ? `${value.toFixed(1)}%` : 'N/A',
                                    title
                                ]}
                            />
                            <Line
                                type="monotone"
                                dataKey="value"
                                stroke={color}
                                strokeWidth={2}
                                dot={false}
                                activeDot={{ r: 4, fill: color }}
                            />
                        </LineChart>
                    </ResponsiveContainer>
                </div>

                {/* Stats Footer */}
                {state === 'IDLE' && (
                    <div className="grid grid-cols-3 gap-2 mt-2 pt-2 border-t border-white/5">
                        <div className="text-center">
                            <p className="text-lg font-bold" style={{ color }}>{metrics.current.toFixed(1)}</p>
                            <p className="text-[9px] text-gray-500 uppercase">Current</p>
                        </div>
                        <div className="text-center">
                            <p className="text-lg font-bold text-gray-300">{metrics.avg.toFixed(1)}</p>
                            <p className="text-[9px] text-gray-500 uppercase">Average</p>
                        </div>
                        <div className="text-center">
                            <p className="text-lg font-bold text-amber-400">{metrics.max.toFixed(1)}</p>
                            <p className="text-[9px] text-gray-500 uppercase">Peak</p>
                        </div>
                    </div>
                )}
            </div>
        </EnterpriseWidgetWrapper>
    );
}

function generateDemoData(): { time: string; value: number }[] {
    // Basic demo data generator
    const points = 24;
    const data: { time: string; value: number }[] = [];
    const now = new Date();

    for (let i = points - 1; i >= 0; i--) {
        const time = new Date(now.getTime() - i * 60000 * 60); // 1h intervals roughly
        data.push({
            time: time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            value: 20 + Math.random() * 60 + Math.sin(i / 5) * 10,
        });
    }

    return data;
}
export default ZabbixGraphWidget;
