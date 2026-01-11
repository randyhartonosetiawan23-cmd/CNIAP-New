'use client';

import { useState, useEffect } from 'react';
import { Activity, Database, HardDrive, Loader2, RefreshCw, Server, Wifi } from 'lucide-react';

interface DependencyHealth {
    name: string;
    status: 'healthy' | 'degraded' | 'unhealthy' | 'error' | 'unavailable';
    latency_ms?: number;
    message?: string;
}

interface DeepHealthData {
    overall: string;
    timestamp: string;
    dependencies: Record<string, DependencyHealth>;
}

const statusColors: Record<string, string> = {
    healthy: 'bg-emerald-500',
    degraded: 'bg-amber-500',
    unhealthy: 'bg-red-500',
    error: 'bg-red-600',
    unavailable: 'bg-gray-500',
};

const statusTextColors: Record<string, string> = {
    healthy: 'text-emerald-400',
    degraded: 'text-amber-400',
    unhealthy: 'text-red-400',
    error: 'text-red-500',
    unavailable: 'text-gray-400',
};

const iconMap: Record<string, React.ElementType> = {
    database: Database,
    redis: HardDrive,
    rabbitmq: Server,
    go_engine: Wifi,
    rust_engine: Activity,
};

export function DeepHealthWidget() {
    const [data, setData] = useState<DeepHealthData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [lastRefresh, setLastRefresh] = useState<Date | null>(null);

    const fetchHealth = async () => {
        try {
            setLoading(true);
            const response = await fetch('/api/v1/health/deep');
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const result = await response.json();
            setData(result);
            setError(null);
            setLastRefresh(new Date());
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unknown error');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchHealth();
        const interval = setInterval(fetchHealth, 30000); // Refresh every 30s
        return () => clearInterval(interval);
    }, []);

    const healthyCount = data
        ? Object.values(data.dependencies).filter((d) => d.status === 'healthy').length
        : 0;
    const totalCount = data ? Object.keys(data.dependencies).length : 0;
    const healthPercent = totalCount > 0 ? Math.round((healthyCount / totalCount) * 100) : 0;

    return (
        <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 rounded-2xl p-6 border border-slate-700/50 shadow-xl">
            {/* Header */}
            <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                    <div className={`p-2 rounded-lg ${data?.overall === 'healthy' ? 'bg-emerald-500/20' : 'bg-amber-500/20'}`}>
                        <Activity className={`w-5 h-5 ${data?.overall === 'healthy' ? 'text-emerald-400' : 'text-amber-400'}`} />
                    </div>
                    <div>
                        <h3 className="text-lg font-semibold text-white">System Health</h3>
                        <p className="text-sm text-slate-400">Infrastructure Status</p>
                    </div>
                </div>
                <button
                    onClick={fetchHealth}
                    disabled={loading}
                    className="p-2 rounded-lg bg-slate-700/50 hover:bg-slate-700 transition-colors disabled:opacity-50"
                >
                    <RefreshCw className={`w-4 h-4 text-slate-400 ${loading ? 'animate-spin' : ''}`} />
                </button>
            </div>

            {/* Health Ring */}
            <div className="flex items-center justify-center mb-6">
                <div className="relative">
                    <svg className="w-32 h-32 transform -rotate-90">
                        <circle
                            cx="64"
                            cy="64"
                            r="56"
                            stroke="currentColor"
                            strokeWidth="8"
                            fill="none"
                            className="text-slate-700"
                        />
                        <circle
                            cx="64"
                            cy="64"
                            r="56"
                            stroke="currentColor"
                            strokeWidth="8"
                            fill="none"
                            strokeDasharray={`${healthPercent * 3.52} 352`}
                            className={healthPercent === 100 ? 'text-emerald-500' : 'text-amber-500'}
                            strokeLinecap="round"
                        />
                    </svg>
                    <div className="absolute inset-0 flex items-center justify-center flex-col">
                        <span className="text-3xl font-bold text-white">{healthPercent}%</span>
                        <span className="text-xs text-slate-400">{healthyCount}/{totalCount}</span>
                    </div>
                </div>
            </div>

            {/* Dependencies List */}
            <div className="space-y-3">
                {loading && !data ? (
                    <div className="flex items-center justify-center py-4">
                        <Loader2 className="w-6 h-6 text-slate-400 animate-spin" />
                    </div>
                ) : error ? (
                    <div className="text-center py-4 text-red-400 text-sm">{error}</div>
                ) : (
                    data &&
                    Object.entries(data.dependencies).map(([name, dep]) => {
                        const Icon = iconMap[name] || Server;
                        return (
                            <div
                                key={name}
                                className="flex items-center justify-between p-3 rounded-xl bg-slate-800/50 border border-slate-700/50"
                            >
                                <div className="flex items-center gap-3">
                                    <div className={`p-2 rounded-lg ${dep.status === 'healthy' ? 'bg-slate-700/50' : 'bg-red-500/20'}`}>
                                        <Icon className={`w-4 h-4 ${statusTextColors[dep.status]}`} />
                                    </div>
                                    <div>
                                        <p className="text-sm font-medium text-white capitalize">{name.replace('_', ' ')}</p>
                                        {dep.latency_ms && (
                                            <p className="text-xs text-slate-500">{dep.latency_ms.toFixed(1)}ms</p>
                                        )}
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className={`text-xs font-medium ${statusTextColors[dep.status]} capitalize`}>
                                        {dep.status}
                                    </span>
                                    <div className={`w-2 h-2 rounded-full ${statusColors[dep.status]}`} />
                                </div>
                            </div>
                        );
                    })
                )}
            </div>

            {/* Footer */}
            {lastRefresh && (
                <p className="text-center text-xs text-slate-500 mt-4">
                    Updated: {lastRefresh.toLocaleTimeString()}
                </p>
            )}
        </div>
    );
}

export default DeepHealthWidget;
