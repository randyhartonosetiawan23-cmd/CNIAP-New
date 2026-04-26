'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { BentoCard } from '@/components/ui/BentoCard';
import { useToast } from '@/context/ToastContext';
import { useConfirmAction } from '@/hooks/useConfirmAction';
import { rollbackApi, type SnapshotResponse, type RollbackResponse } from '@/services/rollbackApi';
import { 
    History, 
    RotateCcw, 
    ShieldCheck, 
    Clock, 
    Database, 
    ArrowRight,
    Search,
    AlertCircle,
    Activity,
    Server
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';

export default function RollbackPage() {
    const [snapshots, setSnapshots] = useState<SnapshotResponse[]>([]);
    const [history, setHistory] = useState<RollbackResponse[]>([]);
    const [loading, setLoading] = useState(true);
    const [executing, setExecuting] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const { showSuccess, showError } = useToast();
    const { confirmWarning } = useConfirmAction();

    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            const [snapData, histData] = await Promise.all([
                rollbackApi.listSnapshots(),
                rollbackApi.getHistory()
            ]);
            setSnapshots(snapData.items || []);
            setHistory(histData.items || []);
        } catch {
            showError('Sync Error', 'Failed to synchronize rollback data from engine');
        } finally {
            setLoading(false);
        }
    }, [showError]);

    useEffect(() => {
        const timer = setTimeout(() => {
            void fetchData();
        }, 0);
        return () => clearTimeout(timer);
    }, [fetchData]);

    const handleRollback = (snapshot: SnapshotResponse) => {
        confirmWarning(
            `Rollback ${snapshot.device_name}?`,
            `Restore configuration from ${new Date(snapshot.created_at).toLocaleString()}. This action will disrupt services momentarily.`,
            async () => {
                setExecuting(snapshot.id);
                try {
                    await rollbackApi.executeRollback(snapshot.id, snapshot.device_name);
                    showSuccess('Rollback Initiated', `Configuration restoration sequence started for ${snapshot.device_name}`);
                    void fetchData();
                } catch {
                    showError('Execution Failed', 'The rollback sequence was rejected by the network engine');
                } finally {
                    setExecuting(null);
                }
            },
            'Rollback'
        );
    };

    const filteredSnapshots = snapshots.filter(s => 
        s.device_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.triggered_by.toLowerCase().includes(searchQuery.toLowerCase())
    );

    return (
        <PageContainer>
            <PageHeader 
                title="Configuration Rollback"
                subtitle="Restore network device configurations to verified historical snapshots."
                icon={RotateCcw}
                breadcrumbs={[
                    { label: 'Automation', href: '/automation' },
                    { label: 'Rollback' }
                ]}
                actions={
                    <Button variant="outline" size="sm" onClick={fetchData} isLoading={loading}>
                        <Activity className="w-4 h-4 mr-2" />
                        Sync Engine
                    </Button>
                }
            />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-6">
                {/* Main Snapshot Timeline */}
                <div className="lg:col-span-8 space-y-6">
                    <Card className="p-4 bg-surface/40 backdrop-blur-md border-[rgba(255,255,255,0.05)]">
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                            <input 
                                type="text"
                                placeholder="Filter snapshots by device or trigger..."
                                className="w-full bg-[rgba(0,0,0,0.2)] border border-[rgba(255,255,255,0.1)] rounded-xl py-2 pl-10 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-[rgba(79,70,229,0.5)]"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                            />
                        </div>
                    </Card>

                    <div className="space-y-4">
                        <AnimatePresence mode="popLayout">
                            {loading ? (
                                Array.from({ length: 3 }).map((_, i) => (
                                    <div key={i} className="h-32 w-full bg-[rgba(255,255,255,0.05)] animate-pulse rounded-[24px]" />
                                ))
                            ) : filteredSnapshots.length === 0 ? (
                                <div className="text-center py-20 bg-[rgba(255,255,255,0.05)] rounded-[24px] border border-dashed border-[rgba(255,255,255,0.1)]">
                                    <Database className="w-12 h-12 mx-auto text-muted-foreground mb-4 opacity-[0.2]" />
                                    <p className="text-muted-foreground">No historical snapshots found</p>
                                </div>
                            ) : (
                                filteredSnapshots.map((snap, idx) => (
                                    <motion.div
                                        key={snap.id}
                                        initial={{ opacity: 0, x: -20 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        transition={{ delay: idx * 0.05 }}
                                    >
                                        <BentoCard 
                                            className="hover:border-[rgba(79,70,229,0.3)] group"
                                            noPadding
                                        >
                                            <div className="p-6 flex items-center justify-between">
                                                <div className="flex items-center gap-4">
                                                    <div className="h-12 w-12 rounded-2xl bg-[rgba(79,70,229,0.1)] flex items-center justify-center border border-[rgba(79,70,229,0.2)]">
                                                        <Server className="w-6 h-6 text-indigo-400" />
                                                    </div>
                                                    <div>
                                                        <div className="flex items-center gap-2">
                                                            <h3 className="font-semibold text-lg">{snap.device_name}</h3>
                                                            <Badge variant="secondary" className="text-[10px] uppercase tracking-wider">
                                                                {snap.config_type}
                                                            </Badge>
                                                        </div>
                                                        <div className="flex items-center gap-3 text-sm text-muted-foreground mt-1">
                                                            <span className="flex items-center gap-1">
                                                                <Clock className="w-3.5 h-3.5" />
                                                                {new Date(snap.created_at).toLocaleString()}
                                                            </span>
                                                            <span className="flex items-center gap-1">
                                                                <ShieldCheck className="w-3.5 h-3.5" />
                                                                {snap.triggered_by}
                                                            </span>
                                                        </div>
                                                    </div>
                                                </div>
                                                <Button 
                                                    onClick={() => handleRollback(snap)}
                                                    isLoading={executing === snap.id}
                                                    variant="outline"
                                                    className="group-hover:bg-indigo-500 group-hover:text-white group-hover:border-indigo-400 transition-all duration-300"
                                                >
                                                    <RotateCcw className="w-4 h-4 mr-2" />
                                                    Rollback
                                                </Button>
                                            </div>
                                        </BentoCard>
                                    </motion.div>
                                ))
                            )}
                        </AnimatePresence>
                    </div>
                </div>

                {/* Sidebar History */}
                <div className="lg:col-span-4 space-y-6">
                    <BentoCard title="Recent Activity" icon={History}>
                        <div className="space-y-4 mt-2">
                            {history.slice(0, 8).map((hist, idx) => (
                                <motion.div 
                                    key={hist.id}
                                    initial={{ opacity: 0, y: 10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{ delay: 0.3 + (idx * 0.05) }}
                                    className="flex items-start gap-3 p-3 rounded-xl bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.05)]"
                                >
                                    <div className={cn(
                                        "mt-1 w-2 h-2 rounded-full",
                                        hist.status === 'completed' ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]" :
                                        hist.status === 'failed' ? "bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.5)]" : "bg-amber-500 animate-pulse"
                                    )} />
                                    <div className="flex-1 min-w-0">
                                        <div className="flex justify-between items-center">
                                            <p className="text-sm font-medium truncate">{hist.device_name}</p>
                                            <span className="text-[10px] text-muted-foreground">
                                                {new Date(hist.started_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                            </span>
                                        </div>
                                        <p className="text-[11px] text-muted-foreground mt-0.5">
                                            {hist.status === 'completed' ? 'Successfully restored' : 
                                             hist.status === 'failed' ? 'Restoration failed' : 'Rollback in progress...'}
                                        </p>
                                    </div>
                                </motion.div>
                            ))}
                            {history.length === 0 && !loading && (
                                <p className="text-center text-sm text-muted-foreground py-4 italic">No recent rollbacks</p>
                            )}
                        </div>
                        <Button variant="ghost" size="sm" className="w-full mt-4 text-xs text-indigo-400 hover:text-indigo-300">
                            View Full Audit Trail <ArrowRight className="w-3 h-3 ml-1" />
                        </Button>
                    </BentoCard>

                    <Card className="p-5 bg-[rgba(79,70,229,0.1)] border-[rgba(79,70,229,0.2)]">
                        <div className="flex items-start gap-3">
                            <AlertCircle className="w-5 h-5 text-indigo-400 shrink-0 mt-0.5" />
                            <div>
                                <h4 className="text-sm font-semibold text-indigo-300">Resilience Tip</h4>
                                <p className="text-xs text-[rgba(79,70,229,0.7)] mt-1 leading-relaxed">
                                    The system automatically takes a &apos;Pre-Flight&apos; snapshot before any automated configuration change. 
                                    Manual snapshots are recommended before hardware maintenance.
                                </p>
                            </div>
                        </div>
                    </Card>
                </div>
            </div>
        </PageContainer>
    );
}
