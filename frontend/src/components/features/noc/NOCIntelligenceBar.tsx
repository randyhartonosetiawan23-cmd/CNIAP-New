/**
 * NOC Intelligence Bar - CNIAP v2
 * 
 * A high-visibility, cinematic alerting component for the Operations Center.
 * Aggregates critical system signals into a single actionable stream.
 */

"use client";

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    ShieldAlert,
    Activity,
    Zap,
    ChevronRight,
    ExternalLink,
    Info
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { apiFetch } from '@/lib/api-client';

interface IntelSignal {
    id: string;
    source: 'security' | 'traffic' | 'system' | 'ai';
    severity: 'critical' | 'warning' | 'info';
    message: string;
    timestamp: string;
    actionHref?: string;
}

export function NOCIntelligenceBar() {
    const [signals, setSignals] = useState<IntelSignal[]>([]);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [isVisible, setIsVisible] = useState(true);
    const [pollDelayMs, setPollDelayMs] = useState(60000);

    useEffect(() => {
        const fetchSignals = async () => {
            try {
                const rawList = await apiFetch<unknown[]>('/zabbix/problems?limit=5');
                const normalized = (rawList as Record<string, unknown>[]).map((p) => {
                    const name = String(p.name || 'Zabbix Alert');
                    const sev = String(p.severity || '0');
                    const clock = Number(p.clock || Date.now() / 1000);
                    const eventId = p.eventid ? String(p.eventid) : '';
                    const id = `zbx-${String(p.eventid || p.triggerid || name)}`;

                    const severity: IntelSignal['severity'] = sev === '5' || sev === '4'
                        ? 'critical'
                        : sev === '3' || sev === '2'
                            ? 'warning'
                            : 'info';

                    const messageLower = name.toLowerCase();
                    const source: IntelSignal['source'] = messageLower.includes('radius') || messageLower.includes('auth')
                        ? 'security'
                        : messageLower.includes('traffic') || messageLower.includes('netflow')
                            ? 'traffic'
                            : messageLower.includes('anomaly') || messageLower.includes('ai')
                                ? 'ai'
                                : 'system';

                    return {
                        id,
                        source,
                        severity,
                        message: name,
                        timestamp: new Date(clock * 1000).toISOString(),
                        actionHref: eventId ? `/monitoring?eventid=${eventId}` : undefined
                    } as IntelSignal;
                });

                setSignals(normalized);
                // Recover quickly once upstream responds again.
                setPollDelayMs(60000);
            } catch (e) {
                const message = e instanceof Error ? e.message : String(e);
                const isZabbixUpstreamUnavailable = message.includes('upstream_unavailable') && message.includes('zabbix');

                if (isZabbixUpstreamUnavailable) {
                    // Avoid high-frequency error spam while upstream is known unavailable.
                    console.info("NOC Intelligence: Zabbix API unavailable, entering degraded polling mode.");
                    setPollDelayMs((prev) => Math.min(prev * 2, 5 * 60 * 1000));
                } else {
                    console.warn("NOC Intelligence Sync Failed", e);
                }
                setSignals([]);
            }
        };

        fetchSignals();
        const interval = setInterval(fetchSignals, pollDelayMs);
        return () => clearInterval(interval);
    }, [pollDelayMs]);

    // Cycle signals every 8 seconds
    useEffect(() => {
        if (signals.length <= 1) return;
        const interval = setInterval(() => {
            setCurrentIndex((prev) => (prev + 1) % signals.length);
        }, 8000);
        return () => clearInterval(interval);
    }, [signals]);

    if (!isVisible || signals.length === 0) return null;

    const current = signals[currentIndex];

    const getSeverityStyles = (sev: IntelSignal['severity']) => {
        switch (sev) {
            case 'critical': return "bg-[rgba(244,63,94,0.1)] text-rose-400 border-[rgba(244,63,94,0.2)] shadow-[0_0_15px_rgba(244,63,94,0.15)]";
            case 'warning': return "bg-amber-500/10 text-amber-400 border-amber-500/20";
            default: return "bg-blue-500/10 text-blue-400 border-blue-500/20";
        }
    };

    const getSourceIcon = (source: IntelSignal['source']) => {
        switch (source) {
            case 'security': return <ShieldAlert className="w-4 h-4" />;
            case 'traffic': return <Activity className="w-4 h-4" />;
            case 'ai': return <Zap className="w-4 h-4" />;
            default: return <Info className="w-4 h-4" />;
        }
    };

    return (
        <div className="px-4 md:px-0 mb-6">
            <div className={cn(
                "relative overflow-hidden rounded-2xl border transition-all duration-500 group",
                getSeverityStyles(current.severity)
            )}>
                {/* Cinematic Background Scan line */}
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-[rgba(255,255,255,0.05)] to-transparent w-[200%] -translate-x-full animate-[shimmer_3s_infinite]" />

                <div className="flex items-center justify-between p-3 md:p-4 gap-4">
                    <div className="flex items-center gap-4 flex-1 min-w-0">
                        {/* Status Indicator */}
                        <div className="hidden sm:flex shrink-0 w-10 h-10 rounded-xl items-center justify-center bg-[rgba(0,0,0,0.2)] border border-[rgba(255,255,255,0.05)]">
                            {getSourceIcon(current.source)}
                        </div>

                        <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-0.5">
                                <span className="text-[10px] uppercase font-black tracking-widest opacity-60">
                                    Intel Pulse: {current.source}
                                </span>
                                <span className="w-1 h-1 rounded-full bg-current opacity-30" />
                                <span className="text-[9px] font-mono opacity-50">
                                    {new Date(current.timestamp).toLocaleTimeString()}
                                </span>
                            </div>
                            <AnimatePresence mode="wait">
                                <motion.p
                                    key={current.id}
                                    initial={{ opacity: 0, y: 5 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -5 }}
                                    className="text-xs md:text-sm font-bold truncate tracking-tight text-[rgba(255,255,255,0.9)]"
                                >
                                    {current.message}
                                </motion.p>
                            </AnimatePresence>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        {current.actionHref && (
                            <Button
                                variant="ghost"
                                size="sm"
                                asChild
                                className="h-8 px-3 text-[10px] font-black uppercase text-inherit border border-current/10 hover:bg-current/5 transition-all"
                            >
                                <a href={current.actionHref}>
                                    Analyze <ChevronRight className="w-3 h-3 ml-1" />
                                </a>
                            </Button>
                        )}
                        <button
                            onClick={() => setIsVisible(false)}
                            className="p-1 text-inherit opacity-30 hover:opacity-100 transition-opacity"
                        >
                            <ExternalLink className="w-3 h-3 rotate-45" />
                        </button>
                    </div>
                </div>

                {/* Progress Bar (Signal Cycle) */}
                <div className="absolute bottom-0 left-0 h-0.5 bg-current/20 w-full overflow-hidden">
                    <motion.div
                        key={currentIndex}
                        initial={{ x: '-100%' }}
                        animate={{ x: '0%' }}
                        transition={{ duration: 8, ease: 'linear' }}
                        className="h-full bg-current"
                    />
                </div>
            </div>
        </div>
    );
}
