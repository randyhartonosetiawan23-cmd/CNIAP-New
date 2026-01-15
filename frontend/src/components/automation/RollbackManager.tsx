'use client';

import React, { useState, useEffect } from 'react';
import { History, RotateCcw, Camera, FileCode, CheckCircle, AlertTriangle } from 'lucide-react';
import { rollbackApi, SnapshotResponse, RollbackResponse } from '@/services/rollbackApi';
import { toast } from 'react-hot-toast';
import { motion } from 'framer-motion';

export default function RollbackManager() {
    const [snapshots, setSnapshots] = useState<SnapshotResponse[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [selectedSnapshot, setSelectedSnapshot] = useState<string | null>(null);

    const loadData = async () => {
        setIsLoading(true);
        try {
            const data = await rollbackApi.listSnapshots();
            setSnapshots(data.items);
        } catch (err) {
            console.error(err);
            toast.error('Failed to load snapshots');
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        loadData();
    }, []);

    const handleRollback = async (snapshot: SnapshotResponse) => {
        if (!confirm(`Confirm rollback for ${snapshot.device_name} to snapshot from ${new Date(snapshot.created_at).toLocaleString()}?`)) return;

        try {
            await rollbackApi.executeRollback(snapshot.id, snapshot.device_name);
            toast.success('Rollback initiated successfully');
            loadData(); // Refresh to show history updates if we had a history view
        } catch (err) {
            toast.error('Failed to initiate rollback');
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center">
                <h3 className="text-lg font-medium text-white flex items-center gap-2">
                    <History className="text-amber-400" size={20} />
                    Configuration Checkpoints
                </h3>
                <button
                    onClick={loadData}
                    className="p-2 text-slate-400 hover:text-white transition-colors"
                >
                    Refresh
                </button>
            </div>

            {isLoading && <div className="text-slate-500 text-center py-4">Loading snapshots...</div>}

            {!isLoading && snapshots.length === 0 && (
                <div className="text-slate-500 text-center py-8 border border-dashed border-slate-800 rounded-lg">
                    No configuration snapshots found.
                    <br />
                    <span className="text-xs">Snapshots are created automatically during backups.</span>
                </div>
            )}

            <div className="grid gap-3 max-h-[400px] overflow-y-auto pr-2 custom-scrollbar">
                {snapshots.map((snap) => (
                    <motion.div
                        key={snap.id}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="p-3 bg-black/40 border border-slate-800 rounded-lg group hover:border-slate-700 transition-all"
                    >
                        <div className="flex justify-between items-start">
                            <div className="flex gap-3">
                                <div className="bg-slate-900 p-2 rounded-md h-fit">
                                    <FileCode size={16} className="text-sky-400" />
                                </div>
                                <div>
                                    <div className="text-sm font-medium text-white">{snap.device_name}</div>
                                    <div className="text-xs text-slate-400 flex items-center gap-2 mt-1">
                                        <span className={snap.triggered_by === 'manual' ? 'text-amber-400' : 'text-slate-500'}>
                                            {snap.triggered_by}
                                        </span>
                                        <span>•</span>
                                        <span>{new Date(snap.created_at).toLocaleString()}</span>
                                    </div>
                                </div>
                            </div>

                            <button
                                onClick={() => handleRollback(snap)}
                                className="px-3 py-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-500 text-xs rounded-md border border-amber-500/20 transition-all opacity-0 group-hover:opacity-100 flex items-center gap-1"
                            >
                                <RotateCcw size={12} /> Restore
                            </button>
                        </div>
                    </motion.div>
                ))}
            </div>
        </div>
    );
}
