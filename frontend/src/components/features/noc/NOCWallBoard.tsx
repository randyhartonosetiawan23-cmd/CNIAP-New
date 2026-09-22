// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Route icon imports through the application icon registry.
// REASON  : Centralize Tabler icon usage behind the application icon registry.
// IMPACT  : Frontend icon source boundary only; component behavior remains unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17

'use client';

// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Preserve Zabbix outage semantics and remove non-functional rotating placeholder views.
// REASON  : Failed requests rendered false 100% health, while visible tabs only changed placeholder copy.
// IMPACT  : Read-only NOC wallboard status rendering and controls; API contracts are unchanged.
// REF     : UI-AUDIT-ORPHAN-ROUTES-2026-09-16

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
} from '@/lib/icons';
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
}

export function NOCWallBoard({
 refreshInterval = 30,
}: WallBoardProps) {
 const [isFullscreen, setIsFullscreen] = useState(false);
 const [soundEnabled, setSoundEnabled] = useState(true);
 const [sourceStatus, setSourceStatus] = useState({ hosts: 'loading', problems: 'loading' });
 const [stats, setStats] = useState<NOCStats>({
 totalHosts: 0,
 onlineHosts: 0,
 offlineHosts: 0,
 criticalAlerts: 0,
 warningAlerts: 0,
 healthScore: 100,
 });
 const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
 const [isRefreshing, setIsRefreshing] = useState(true);

 const fetchStats = useCallback(async () => {
 setIsRefreshing(true);
 const [hostsResult, problemsResult] = await Promise.allSettled([
 apiFetch<{ hostid: string; available: string }[]>('/zabbix/hosts'),
 apiFetch<{ severity: string }[]>('/zabbix/problems'),
 ]);
 setSourceStatus({
 hosts: hostsResult.status === 'fulfilled' ? 'available' : 'unavailable',
 problems: problemsResult.status === 'fulfilled' ? 'available' : 'unavailable',
 });

 if (hostsResult.status === 'fulfilled') {
 const hosts = Array.isArray(hostsResult.value) ? hostsResult.value : [];
 const online = hosts.filter(h => h.available === '1').length;
 setStats(current => ({
 ...current,
 totalHosts: hosts.length,
 onlineHosts: online,
 offlineHosts: hosts.length - online,
 healthScore: hosts.length > 0 ? Math.round((online / hosts.length) * 100) : 100,
 }));
 }

 if (problemsResult.status === 'fulfilled') {
 const problems = Array.isArray(problemsResult.value) ? problemsResult.value : [];
 const critical = problems.filter(p => p.severity >= '4').length;
 const warning = problems.filter(p => p.severity === '2' || p.severity === '3').length;
 setStats(current => ({ ...current, criticalAlerts: critical, warningAlerts: warning }));

 if (soundEnabled && critical > 0) {
 // Browser audio API for alerts
 try {
 const audio = new Audio('/alert-sound.mp3');
 audio.volume = 0.5;
 audio.play().catch(() => { }); // Ignore autoplay restrictions
 } catch { }
 }
 }

 if (hostsResult.status === 'fulfilled' || problemsResult.status === 'fulfilled') {
 setLastUpdate(new Date());
 }
 setIsRefreshing(false);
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

 const hasVerifiedHealth = sourceStatus.hosts === 'available' && stats.totalHosts > 0;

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
 </div>

 <div className="flex items-center gap-3">
 {/* Live Clock */}
 <LiveClock />

 {/* Last Update */}
 <div className="flex items-center gap-2 text-sm text-gray-400">
 <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
 {lastUpdate ? lastUpdate.toLocaleTimeString() : 'Never'}
 </div>

 {/* Controls */}
 <button
 type="button"
 onClick={() => setSoundEnabled(!soundEnabled)}
 className={`p-2 rounded-lg transition-colors ${soundEnabled ? 'bg-[rgba(16,185,129,0.2)] text-emerald-400' : 'bg-[rgba(255,255,255,0.05)] text-gray-400'}`}
 title="Sound alerts"
 aria-label={soundEnabled ? 'Disable sound alerts' : 'Enable sound alerts'}
 >
 {soundEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
 </button>

 <button
 type="button"
 onClick={toggleFullscreen}
 className="p-2 bg-[rgba(255,255,255,0.05)] hover:bg-[rgba(255,255,255,0.1)] rounded-lg transition-colors"
 title="Toggle fullscreen (F11)"
 aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
 >
 {isFullscreen ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
 </button>
 </div>
 </div>

 {/* Main Stats Grid */}
 <div className="p-6">
 {(sourceStatus.hosts === 'unavailable' || sourceStatus.problems === 'unavailable') && (
 <div role="alert" className="mb-6 border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-300">
 Wallboard data unavailable from {[
 sourceStatus.hosts === 'unavailable' ? 'Hosts' : null,
 sourceStatus.problems === 'unavailable' ? 'Problems' : null,
 ].filter(Boolean).join(', ')}. Metrics marked N/A cannot be verified.
 </div>
 )}
 <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-6 gap-6">
 {/* Health Score - Large */}
 <Card className="col-span-2 p-8 flex flex-col items-center justify-center relative overflow-hidden">
 <div className="absolute inset-0 bg-linear-to-br from-[rgba(79,70,229,0.1)] to-purple-500/10" />
 <div className="relative">
 <div className={`text-8xl font-black ${!hasVerifiedHealth ? 'text-gray-400' : stats.healthScore >= 90 ? 'text-emerald-400' :
 stats.healthScore >= 70 ? 'text-amber-400' : 'text-red-400'
 }`}>
 {hasVerifiedHealth ? `${stats.healthScore}%` : 'N/A'}
 </div>
 <p className="text-center text-gray-400 mt-2 tracking-wider text-sm font-bold">
 System Health
 </p>
 </div>
 </Card>

 {/* Online Hosts */}
 <StatCard
 label="Online"
 value={sourceStatus.hosts === 'available' ? stats.onlineHosts : 'N/A'}
 total={sourceStatus.hosts === 'available' ? stats.totalHosts : undefined}
 icon={<CheckCircle2 className="w-8 h-8" />}
 color="emerald"
 />

 {/* Offline Hosts */}
 <StatCard
 label="Offline"
 value={sourceStatus.hosts === 'available' ? stats.offlineHosts : 'N/A'}
 icon={<XCircle className="w-8 h-8" />}
 color="red"
 pulse={sourceStatus.hosts === 'available' && stats.offlineHosts > 0}
 />

 {/* Critical Alerts */}
 <StatCard
 label="Critical"
 value={sourceStatus.problems === 'available' ? stats.criticalAlerts : 'N/A'}
 icon={<AlertTriangle className="w-8 h-8" />}
 color="red"
 pulse={sourceStatus.problems === 'available' && stats.criticalAlerts > 0}
 />

 {/* Warning Alerts */}
 <StatCard
 label="Warnings"
 value={sourceStatus.problems === 'available' ? stats.warningAlerts : 'N/A'}
 icon={<AlertTriangle className="w-8 h-8" />}
 color="amber"
 />
 </div>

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
 value: number | string;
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
 <p className="text-gray-400 text-sm tracking-wider mt-1">
 {label}
 </p>
 </Card>
 );
}

export default NOCWallBoard;
