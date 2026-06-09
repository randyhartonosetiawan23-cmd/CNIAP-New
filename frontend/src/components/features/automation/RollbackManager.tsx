'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { History, RotateCcw, FileCode, Clock } from 'lucide-react';
import { rollbackApi, type SnapshotResponse } from '@/services/rollback-api';
import { motion } from 'framer-motion';
import { useToast } from '@/context/ToastContext';
import { BentoCard } from '@/components/ui/BentoCard';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Link } from 'react-router';

export default function RollbackManager() {
    const [snapshots, setSnapshots] = useState<SnapshotResponse[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const { showSuccess, showError } = useToast();

    const loadData = useCallback(async () => {
        setIsLoading(true);
        try {
            const data = await rollbackApi.listSnapshots();
            setSnapshots(data.items || []);
        } catch {
            showError('Sync Error', 'Failed to load configuration snapshots');
        } finally {
            setIsLoading(false);
        }
    }, [showError]);

    useEffect(() => {
        const initialTimer = setTimeout(() => {
            void loadData();
        }, 0);
        return () => clearTimeout(initialTimer);
    }, [loadData]);

    const handleRollback = async (snapshot: SnapshotResponse) => {
        if (!confirm(`Confirm rollback for ${snapshot.device_name} to snapshot from ${new Date(snapshot.created_at).toLocaleString()}?`)) return;

        try {
            await rollbackApi.executeRollback(snapshot.id, snapshot.device_name);
            showSuccess('Rollback Initiated', `Restoring ${snapshot.device_name} to historical checkpoint.`);
            loadData();
        } catch {
            showError('Execution Failed', 'Rollback sequence was rejected by the engine');
        }
    };

    return (
        <BentoCard 
            title="Configuration Checkpoints" 
            icon={History}
            headerAction={
                <Link to="/automation/rollback" className="text-xs text-indigo-400 hover:text-indigo-300 font-medium">
                    View Full Timeline
                </Link>
            }
        >
            <div className="space-y-4">
                {isLoading && <div className="text-slate-500 text-center py-4 text-sm animate-pulse">Synchronizing snapshots...</div>}

                {!isLoading && snapshots.length === 0 && (
                    <div className="text-slate-500 text-center py-8 border border-dashed border-[rgba(255,255,255,0.05)] rounded-2xl">
                        <p className="text-sm">No checkpoints found</p>
                        <p className="text-[10px] opacity-50 mt-1">Snapshots are created during device backups</p>
                    </div>
                )}

                <div className="grid gap-3 max-h-[400px] overflow-y-auto pr-2 custom-scrollbar">
                    {snapshots.slice(0, 5).map((snap) => (
                        <motion.div
                            key={snap.id}
                            initial={{ opacity: 0, y: 5 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="p-3 bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.05)] rounded-xl group hover:border-[rgba(79,70,229,0.3)] transition-all"
                        >
                            <div className="flex justify-between items-center">
                                <div className="flex gap-3 items-center">
                                    <div className="bg-[rgba(79,70,229,0.1)] p-2 rounded-lg text-indigo-400">
                                        <FileCode size={16} />
                                    </div>
                                    <div className="min-w-0">
                                        <div className="text-sm font-medium text-white truncate">{snap.device_name}</div>
                                        <div className="text-[10px] text-slate-500 flex items-center gap-2 mt-0.5">
                                            <Badge variant="outline" className="px-1 py-0 h-auto text-[9px] bg-[rgba(79,70,229,0.1)] text-indigo-300 border-[rgba(79,70,229,0.2)]">
                                                {snap.triggered_by}
                                            </Badge>
                                            <span className="flex items-center gap-1">
                                                <Clock size={10} />
                                                {new Date(snap.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => handleRollback(snap)}
                                    className="h-7 px-2 text-[10px] hover:bg-indigo-500 hover:text-white transition-all opacity-0 group-hover:opacity-100"
                                >
                                    <RotateCcw size={12} className="mr-1" /> Restore
                                </Button>
                            </div>
                        </motion.div>
                    ))}
                </div>
            </div>
        </BentoCard>
    );
}
