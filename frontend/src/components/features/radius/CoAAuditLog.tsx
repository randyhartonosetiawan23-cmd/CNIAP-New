'use client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CNIAP — CoA Audit Log Component
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Real-time visibility into Change of Authorization (CoA) and Disconnect
 * requests sent to NAS devices.
 *
 * @module components/features/radius/CoAAuditLog
 */

import React, { useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { getCoALogs, type CoAAudit } from '@/services/radiusApi';
import { 
    Clock, 
    ShieldAlert, 
    ShieldCheck, 
    AlertCircle,
    Server,
    User
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format, parseISO } from 'date-fns';

interface CoAAuditLogProps {
    username?: string;
    nasIp?: string;
    limit?: number;
}

export function CoAAuditLog({ username, nasIp, limit = 50 }: CoAAuditLogProps) {
    const [logs, setLogs] = useState<CoAAudit[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchLogs = async () => {
            try {
                const response = await getCoALogs({ username, limit });
                setLogs(Array.isArray(response) ? response : []);
            } catch (err) {
                console.error('Failed to fetch CoA logs', err);
            } finally {
                setLoading(false);
            }
        };

        fetchLogs();
    }, [username, nasIp, limit]);

    if (loading) {
        return (
            <div className="flex items-center justify-center p-20">
                <div className="w-8 h-8 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
            </div>
        );
    }

    if (logs.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center p-20 text-muted-foreground bg-surface-subtle/10 rounded-2xl border border-white/5 border-dashed">
                <AlertCircle className="w-8 h-8 opacity-20 mb-3" />
                <p className="text-sm font-medium">No CoA audit logs found</p>
            </div>
        );
    }

    return (
        <div className="space-y-4">
            {logs.map((log) => (
                <Card 
                    key={log.request_id} 
                    className="p-5 bg-surface-subtle/20 border-white/[0.03] hover:border-white/[0.06] transition-all group"
                >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div className="flex items-start gap-4">
                            <div className={cn(
                                "w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border",
                                log.status === 'success' ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400" :
                                log.status === 'failed' ? "bg-red-500/10 border-red-500/20 text-red-400" :
                                "bg-amber-500/10 border-amber-500/20 text-amber-400"
                            )}>
                                {log.status === 'success' ? <ShieldCheck className="w-5 h-5" /> :
                                 log.status === 'failed' ? <ShieldAlert className="w-5 h-5" /> :
                                 <Clock className="w-5 h-5 animate-pulse" />}
                            </div>
                            
                            <div>
                                <div className="flex items-center gap-2 mb-1">
                                    <span className="font-black uppercase tracking-widest text-[11px] text-primary">
                                        {log.request_type.replace(/_/g, ' ')}
                                    </span>
                                    <span className={cn(
                                        "px-2 py-0.5 rounded-lg text-[9px] font-bold uppercase tracking-wider",
                                        log.status === 'success' ? "bg-emerald-500/20 text-emerald-400" :
                                        log.status === 'failed' ? "bg-red-500/20 text-red-400" :
                                        "bg-amber-500/20 text-amber-400"
                                    )}>
                                        {log.status}
                                    </span>
                                </div>
                                <div className="flex flex-wrap gap-x-4 gap-y-1">
                                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground group-hover:text-foreground transition-colors">
                                        <User className="w-3 h-3 opacity-50" />
                                        <span className="font-mono font-bold leading-none">{log.username}</span>
                                    </div>
                                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground group-hover:text-foreground transition-colors">
                                        <Server className="w-3 h-3 opacity-50" />
                                        <span className="font-mono leading-none">{log.nas_ip}</span>
                                    </div>
                                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground group-hover:text-foreground transition-colors">
                                        <Clock className="w-3 h-3 opacity-50" />
                                        <span className="leading-none">{format(parseISO(log.created_at), 'dd MMM HH:mm:ss')}</span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="flex items-center gap-4 border-t md:border-t-0 pt-4 md:pt-0 border-white/5">
                            {log.latency_ms && (
                                <div className="flex flex-col items-end">
                                    <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/60 mb-0.5">Latency</span>
                                    <span className="text-xs font-mono font-bold text-primary/80">{log.latency_ms.toFixed(0)}ms</span>
                                </div>
                            )}
                            <div className="flex flex-col items-end">
                                <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/60 mb-0.5">ID</span>
                                <span className="text-[10px] font-mono text-muted-foreground/40">{log.request_id.split('-')[0]}…</span>
                            </div>
                        </div>
                    </div>
                    
                    {log.error_message && (
                        <div className="mt-4 p-3 rounded-xl bg-red-500/5 border border-red-500/10 text-[11px] text-red-400/80 font-mono">
                            <span className="font-black uppercase tracking-widest mr-2">Error:</span>
                            {log.error_message}
                        </div>
                    )}
                </Card>
            ))}
        </div>
    );
}
