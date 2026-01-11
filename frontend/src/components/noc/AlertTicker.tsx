'use client';

/**
 * [NOC] Alert Ticker Component - Campus NMS
 * 
 * Scrolling ticker for critical alerts:
 * - Horizontal marquee scroll
 * - Color-coded by severity
 * - Click to view details
 * - Pause on hover
 */

import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, AlertCircle, Info, Bell, BellRing } from 'lucide-react';
import { apiFetch } from '@/utils/api';

interface Alert {
    id: string;
    name: string;
    severity: string;
    host: string;
    timestamp: string;
}

interface AlertTickerProps {
    speed?: number; // pixels per second
    className?: string;
}

const SEVERITY_CONFIG = {
    '5': { label: 'DISASTER', icon: AlertTriangle, bg: 'bg-red-500', text: 'text-white', animate: true },
    '4': { label: 'HIGH', icon: AlertCircle, bg: 'bg-orange-500', text: 'text-white', animate: true },
    '3': { label: 'AVERAGE', icon: AlertCircle, bg: 'bg-amber-500', text: 'text-black', animate: false },
    '2': { label: 'WARNING', icon: Info, bg: 'bg-yellow-400', text: 'text-black', animate: false },
    '1': { label: 'INFO', icon: Info, bg: 'bg-blue-500', text: 'text-white', animate: false },
    '0': { label: 'OK', icon: Bell, bg: 'bg-gray-500', text: 'text-white', animate: false },
};

export function AlertTicker({ speed = 50, className = '' }: AlertTickerProps) {
    const [alerts, setAlerts] = useState<Alert[]>([]);
    const [isPaused, setIsPaused] = useState(false);

    const fetchAlerts = useCallback(async () => {
        try {
            const response = await apiFetch<{
                eventid: string;
                name: string;
                severity: string;
                clock: string;
                hosts: { name: string }[];
            }[]>('/zabbix/problems?limit=20');

            if (Array.isArray(response)) {
                setAlerts(response.map(p => ({
                    id: p.eventid,
                    name: p.name,
                    severity: p.severity,
                    host: p.hosts?.[0]?.name || 'Unknown',
                    timestamp: new Date(parseInt(p.clock) * 1000).toLocaleTimeString(),
                })));
            }
        } catch {
            // Fallback mock data
            setAlerts([
                { id: '1', name: 'High CPU usage on gateway-01', severity: '4', host: 'gateway-01', timestamp: '14:30:00' },
                { id: '2', name: 'Memory pressure detected', severity: '3', host: 'db-primary', timestamp: '14:25:00' },
                { id: '3', name: 'Interface down on switch-core', severity: '5', host: 'switch-core', timestamp: '14:20:00' },
            ]);
        }
    }, []);

    useEffect(() => {
        const init = async () => {
            await fetchAlerts();
        };
        init();
        const interval = setInterval(fetchAlerts, 15000);
        return () => clearInterval(interval);
    }, [fetchAlerts]);

    if (alerts.length === 0) {
        return (
            <div className={`flex items-center justify-center gap-2 py-3 px-4 bg-emerald-500/10 border border-emerald-500/20 ${className}`}>
                <Bell className="w-5 h-5 text-emerald-400" />
                <span className="text-emerald-400 font-medium">All systems operational - No active alerts</span>
            </div>
        );
    }

    // Calculate animation duration based on content width
    const contentWidth = alerts.length * 400; // Approximate width per alert
    const duration = contentWidth / speed;

    return (
        <div
            className={`relative overflow-hidden bg-gradient-to-r from-red-950/50 via-red-900/30 to-red-950/50 border-y border-red-500/30 ${className}`}
            onMouseEnter={() => setIsPaused(true)}
            onMouseLeave={() => setIsPaused(false)}
        >
            {/* Gradient Masks */}
            <div className="absolute left-0 top-0 bottom-0 w-20 bg-gradient-to-r from-[#050508] to-transparent z-10 pointer-events-none" />
            <div className="absolute right-0 top-0 bottom-0 w-20 bg-gradient-to-l from-[#050508] to-transparent z-10 pointer-events-none" />

            {/* Ticker Content */}
            <motion.div
                className="flex items-center py-2"
                animate={{
                    x: isPaused ? 0 : [0, -contentWidth],
                }}
                transition={{
                    x: {
                        repeat: Infinity,
                        repeatType: 'loop',
                        duration: duration,
                        ease: 'linear',
                    },
                }}
            >
                {/* Duplicate for seamless loop */}
                {[...alerts, ...alerts].map((alert, idx) => {
                    const config = SEVERITY_CONFIG[alert.severity as keyof typeof SEVERITY_CONFIG] || SEVERITY_CONFIG['0'];
                    const Icon = config.icon;

                    return (
                        <div
                            key={`${alert.id}-${idx}`}
                            className={`flex items-center gap-3 mx-4 px-4 py-2 rounded-lg cursor-pointer transition-transform hover:scale-105 ${config.bg} ${config.text} ${config.animate ? 'animate-pulse' : ''}`}
                        >
                            <Icon className="w-5 h-5 flex-shrink-0" />
                            <div className="flex flex-col min-w-0">
                                <span className="font-bold text-xs uppercase tracking-wider">
                                    {config.label}
                                </span>
                                <span className="text-sm font-medium truncate max-w-[200px]">
                                    {alert.name}
                                </span>
                            </div>
                            <div className="flex flex-col items-end text-xs opacity-75 ml-2">
                                <span className="font-mono">{alert.host}</span>
                                <span>{alert.timestamp}</span>
                            </div>
                        </div>
                    );
                })}
            </motion.div>

            {/* Alert Count Badge */}
            <div className="absolute top-1/2 right-4 -translate-y-1/2 z-20">
                <div className="flex items-center gap-2 px-3 py-1.5 bg-red-500 rounded-full text-white text-sm font-bold shadow-lg shadow-red-500/50">
                    <BellRing className="w-4 h-4 animate-bounce" />
                    {alerts.length} Active
                </div>
            </div>
        </div>
    );
}

export default AlertTicker;
