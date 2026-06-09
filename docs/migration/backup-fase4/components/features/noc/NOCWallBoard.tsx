'use client';

/**
 * [NOC] WallBoard Component - CNIAP Enterprise
 * 
 * Enterprise-grade NOC wall display with:
 * - Fullscreen kiosk mode (F11)
 * - Auto-rotation between views
 * - Critical alerts prominence
 * - Clock and shift info
 */

import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Maximize2,
    Minimize2,
    Monitor,
    Clock,
    AlertTriangle,
    CheckCircle2,
    XCircle,
    RefreshCw,
    Volume2,
    VolumeX,
    RotateCw,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { apiFetch } from '@/lib/api-client';

interface NOCStats {
    totalHosts: number;
    onlineHosts: number;
    offlineHosts: number;
    criticalAlerts: number;
    warningAlerts: number;
    healthScore: number;
}

interface WallBoardProps {
    refreshInterval?: number; // seconds
    rotationInterval?: number; // seconds for view rotation
}

export function NOCWallBoard({
    refreshInterval = 30,
    rotationInterval = 60,
}: WallBoardProps) {
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [soundEnabled, setSoundEnabled] = useState(true);
    const [autoRotate, setAutoRotate] = useState(true);
    const [activeView, setActiveView] = useState(0);
    const [stats, setStats] = useState<NOCStats>({
        totalHosts: 0,
        onlineHosts: 0,
        offlineHosts: 0,
        criticalAlerts: 0,
        warningAlerts: 0,
        healthScore: 100,
    });
    const [lastUpdate, setLastUpdate] = useState<Date>(new Date());
    const [isRefreshing, setIsRefreshing] = useState(false);

    const views = ['Overview', 'Alerts', 'Topology', 'Performance'];

    const fetchStats = useCallback(async () => {
        setIsRefreshing(true);
        try {
            const [hosts, problems] = await Promise.all([
                apiFetch<{ hostid: string; available: string }[]>('/zabbix/hosts').catch(() => []),
                apiFetch<{ severity: string }[]>('/zabbix/problems').catch(() => []),
            ]);

            const online = Array.isArray(hosts) ? hosts.filter(h => h.available === '1').length : 0;
            const total = Array.isArray(hosts) ? hosts.length : 0;
            const critical = Array.isArray(problems) ? problems.filter(p => p.severity >= '4').length : 0;
            const warning = Array.isArray(problems) ? problems.filter(p => p.severity === '2' || p.severity === '3').length : 0;

            setStats({
                totalHosts: total,
                onlineHosts: online,
                offlineHosts: total - online,
                criticalAlerts: critical,
                warningAlerts: warning,
                healthScore: total > 0 ? Math.round((online / total) * 100) : 100,
            });
            setLastUpdate(new Date());

            // Play sound for new critical alerts
            if (soundEnabled && critical > 0) {
                // Browser audio API for alerts
                try {
                    const audio = new Audio('/alert-sound.mp3');
                    audio.volume = 0.5;
                    audio.play().catch(() => { }); // Ignore autoplay restrictions
                } catch { }
            }
        } catch (err) {
            console.error('Failed to fetch NOC stats:', err);
        } finally {
            setIsRefreshing(false);
        }
    }, [soundEnabled]);

    // Initial fetch and refresh interval
    useEffect(() => {
        const initialTimer = setTimeout(() => {
            void fetchStats();
        }, 0);
        const interval = setInterval(() => {
            void fetchStats();
        }, refreshInterval * 1000);
        return () => {
            clearTimeout(initialTimer);
            clearInterval(interval);
        };
    }, [fetchStats, refreshInterval]);

    // View rotation
    useEffect(() => {
        if (!autoRotate) return;
        const interval = setInterval(() => {
            setActiveView(prev => (prev + 1) % views.length);
        }, rotationInterval * 1000);
        return () => clearInterval(interval);
    }, [autoRotate, rotationInterval, views.length]);

    // Fullscreen toggle
    const toggleFullscreen = () => {
        if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen();
            setIsFullscreen(true);
        } else {
            document.exitFullscreen();
            setIsFullscreen(false);
        }
    };

    // Listen for F11
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'F11') {
                e.preventDefault();
                toggleFullscreen();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);

    return (
        <div className={`${isFullscreen ? 'fixed inset-0 z-50' : ''} bg-[#050508] text-white min-h-screen`}>
            {/* Header Bar */}
            <div className="flex items-center justify-between p-4 border-b border-[rgba(255,255,255,0.1)] bg-[rgba(0,0,0,0.5)]">
                <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2">
                        <Monitor className="w-6 h-6 text-indigo-400" />
                        <span className="text-xl font-bold bg-linear-to-r from-indigo-400 to-purple-400 bg-clip-text text-transparent">
                            NOC WallBoard
                        </span>
                    </div>

                    {/* View Tabs */}
                    <div className="flex bg-[rgba(255,255,255,0.05)] rounded-lg p-1">
                        {views.map((view, idx) => (
                            <button
                                key={view}
                                onClick={() => { setActiveView(idx); setAutoRotate(false); }}
                                className={`px-4 py-1.5 text-sm font-medium rounded-md transition-all ${activeView === idx
                                        ? 'bg-indigo-600 text-white'
                                        : 'text-gray-400 hover:text-white'
                                    }`}
                            >
                                {view}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="flex items-center gap-3">
                    {/* Live Clock */}
                    <LiveClock />

                    {/* Last Update */}
                    <div className="flex items-center gap-2 text-sm text-gray-400">
                        <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
                        {lastUpdate.toLocaleTimeString()}
                    </div>

                    {/* Controls */}
                    <button
                        onClick={() => setAutoRotate(!autoRotate)}
                        className={`p-2 rounded-lg transition-colors ${autoRotate ? 'bg-[rgba(79,70,229,0.2)] text-indigo-400' : 'bg-[rgba(255,255,255,0.05)] text-gray-400'}`}
                        title="Auto-rotate views"
                    >
                        <RotateCw className="w-5 h-5" />
                    </button>

                    <button
                        onClick={() => setSoundEnabled(!soundEnabled)}
                        className={`p-2 rounded-lg transition-colors ${soundEnabled ? 'bg-[rgba(16,185,129,0.2)] text-emerald-400' : 'bg-[rgba(255,255,255,0.05)] text-gray-400'}`}
                        title="Sound alerts"
                    >
                        {soundEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
                    </button>

                    <button
                        onClick={toggleFullscreen}
                        className="p-2 bg-[rgba(255,255,255,0.05)] hover:bg-[rgba(255,255,255,0.1)] rounded-lg transition-colors"
                        title="Toggle fullscreen (F11)"
                    >
                        {isFullscreen ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
                    </button>
                </div>
            </div>

            {/* Main Stats Grid */}
            <div className="p-6">
                <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-6 gap-6">
                    {/* Health Score - Large */}
                    <Card className="col-span-2 p-8 flex flex-col items-center justify-center relative overflow-hidden">
                        <div className="absolute inset-0 bg-linear-to-br from-[rgba(79,70,229,0.1)] to-purple-500/10" />
                        <div className="relative">
                            <div className={`text-8xl font-black ${stats.healthScore >= 90 ? 'text-emerald-400' :
                                    stats.healthScore >= 70 ? 'text-amber-400' : 'text-red-400'
                                }`}>
                                {stats.healthScore}%
                            </div>
                            <p className="text-center text-gray-400 mt-2 uppercase tracking-wider text-sm font-bold">
                                System Health
                            </p>
                        </div>
                    </Card>

                    {/* Online Hosts */}
                    <StatCard
                        label="Online"
                        value={stats.onlineHosts}
                        total={stats.totalHosts}
                        icon={<CheckCircle2 className="w-8 h-8" />}
                        color="emerald"
                    />

                    {/* Offline Hosts */}
                    <StatCard
                        label="Offline"
                        value={stats.offlineHosts}
                        icon={<XCircle className="w-8 h-8" />}
                        color="red"
                        pulse={stats.offlineHosts > 0}
                    />

                    {/* Critical Alerts */}
                    <StatCard
                        label="Critical"
                        value={stats.criticalAlerts}
                        icon={<AlertTriangle className="w-8 h-8" />}
                        color="red"
                        pulse={stats.criticalAlerts > 0}
                    />

                    {/* Warning Alerts */}
                    <StatCard
                        label="Warnings"
                        value={stats.warningAlerts}
                        icon={<AlertTriangle className="w-8 h-8" />}
                        color="amber"
                    />
                </div>

                {/* View Content */}
                <AnimatePresence mode="wait">
                    <motion.div
                        key={activeView}
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -20 }}
                        className="mt-8"
                    >
                        <Card className="p-6 min-h-100">
                            <h2 className="text-xl font-bold mb-4">{views[activeView]} View</h2>
                            <p className="text-gray-400">
                                Content for {views[activeView]} view will be displayed here.
                                Integrate with existing components like TopologyMap, ProblemStatus, etc.
                            </p>
                        </Card>
                    </motion.div>
                </AnimatePresence>
            </div>
        </div>
    );
}

// Helper Components

function LiveClock() {
    const [time, setTime] = useState(new Date());

    useEffect(() => {
        const interval = setInterval(() => setTime(new Date()), 1000);
        return () => clearInterval(interval);
    }, []);

    return (
        <div className="flex items-center gap-2 px-3 py-1.5 bg-[rgba(255,255,255,0.05)] rounded-lg border border-[rgba(255,255,255,0.1)]">
            <Clock className="w-4 h-4 text-indigo-400" />
            <span className="font-mono text-lg font-bold">
                {time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </span>
        </div>
    );
}

interface StatCardProps {
    label: string;
    value: number;
    total?: number;
    icon: React.ReactNode;
    color: 'emerald' | 'red' | 'amber' | 'indigo';
    pulse?: boolean;
}

function StatCard({ label, value, total, icon, color, pulse }: StatCardProps) {
    const colorClasses = {
        emerald: 'text-emerald-400 bg-[rgba(16,185,129,0.1)] border-[rgba(16,185,129,0.2)]',
        red: 'text-red-400 bg-red-500/10 border-red-500/20',
        amber: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
        indigo: 'text-indigo-400 bg-[rgba(79,70,229,0.1)] border-[rgba(79,70,229,0.2)]',
    };

    return (
        <Card className={`p-6 ${pulse ? 'animate-pulse' : ''}`}>
            <div className={`inline-flex p-3 rounded-xl ${colorClasses[color]} mb-4`}>
                {icon}
            </div>
            <div className={`text-4xl font-bold ${colorClasses[color].split(' ')[0]}`}>
                {value}
                {total !== undefined && (
                    <span className="text-lg text-gray-500 font-normal">/{total}</span>
                )}
            </div>
            <p className="text-gray-400 text-sm uppercase tracking-wider mt-1">
                {label}
            </p>
        </Card>
    );
}

export default NOCWallBoard;
