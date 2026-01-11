'use client';

/**
 * [NOC] Quick Actions Panel
 * 
 * Context-aware actionable commands for operators:
 * - Disconnect user sessions
 * - Apply traffic shaping
 * - Acknowledge alerts
 * - Execute remediation scripts
 */

import { useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import {
    UserX,
    Gauge,
    Bell,
    RefreshCw,
    ShieldBan,
    Radio,
    Zap,
    CheckCircle,
    AlertCircle,
} from 'lucide-react';
import { GlassCard } from '@/components/ui/GlassCard';
import { useToast } from '@/context/ToastContext';

interface QuickAction {
    id: string;
    label: string;
    description: string;
    icon: React.ElementType;
    color: string;
    bgColor: string;
    action: () => Promise<void>;
    requiresConfirmation?: boolean;
}

interface QuickActionsPanelProps {
    className?: string;
    selectedIncidentId?: string;
}

export function QuickActionsPanel({ className = '', selectedIncidentId }: QuickActionsPanelProps) {
    const [executingAction, setExecutingAction] = useState<string | null>(null);
    const [confirmAction, setConfirmAction] = useState<QuickAction | null>(null);
    const { showSuccess, showError } = useToast();

    const executeAction = useCallback(async (action: QuickAction) => {
        if (action.requiresConfirmation && !confirmAction) {
            setConfirmAction(action);
            return;
        }

        setExecutingAction(action.id);
        setConfirmAction(null);

        try {
            await action.action();
            showSuccess('Action Executed', `${action.label} completed successfully.`);
        } catch (error) {
            showError('Action Failed', `Failed to execute ${action.label}.`);
            console.error('Action failed:', error);
        } finally {
            setExecutingAction(null);
        }
    }, [confirmAction, showSuccess, showError]);

    const actions: QuickAction[] = [
        {
            id: 'disconnect-user',
            label: 'Disconnect User',
            description: 'Send CoA disconnect to active session',
            icon: UserX,
            color: 'text-rose-400',
            bgColor: 'bg-rose-500/10 hover:bg-rose-500/20 border-rose-500/30',
            requiresConfirmation: true,
            action: async () => {
                // In production: await apiFetch('/radius/coa/disconnect', { method: 'POST', body: {...} });
                await new Promise(resolve => setTimeout(resolve, 1000));
            },
        },
        {
            id: 'apply-rate-limit',
            label: 'Apply Rate Limit',
            description: 'Throttle traffic for selected host',
            icon: Gauge,
            color: 'text-amber-400',
            bgColor: 'bg-amber-500/10 hover:bg-amber-500/20 border-amber-500/30',
            action: async () => {
                await new Promise(resolve => setTimeout(resolve, 800));
            },
        },
        {
            id: 'ack-all-warnings',
            label: 'Acknowledge Warnings',
            description: 'Acknowledge all warning-level alerts',
            icon: Bell,
            color: 'text-blue-400',
            bgColor: 'bg-blue-500/10 hover:bg-blue-500/20 border-blue-500/30',
            action: async () => {
                await new Promise(resolve => setTimeout(resolve, 600));
            },
        },
        {
            id: 'restart-service',
            label: 'Restart Service',
            description: 'Restart RADIUS authentication service',
            icon: RefreshCw,
            color: 'text-emerald-400',
            bgColor: 'bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-500/30',
            requiresConfirmation: true,
            action: async () => {
                await new Promise(resolve => setTimeout(resolve, 2000));
            },
        },
        {
            id: 'block-mac',
            label: 'Block MAC Address',
            description: 'Add MAC to blacklist immediately',
            icon: ShieldBan,
            color: 'text-red-400',
            bgColor: 'bg-red-500/10 hover:bg-red-500/20 border-red-500/30',
            requiresConfirmation: true,
            action: async () => {
                await new Promise(resolve => setTimeout(resolve, 500));
            },
        },
        {
            id: 'trigger-discovery',
            label: 'Network Discovery',
            description: 'Initiate SNMP discovery scan',
            icon: Radio,
            color: 'text-indigo-400',
            bgColor: 'bg-indigo-500/10 hover:bg-indigo-500/20 border-indigo-500/30',
            action: async () => {
                await new Promise(resolve => setTimeout(resolve, 1500));
            },
        },
    ];

    return (
        <GlassCard className={`p-4 ${className}`}>
            {/* Header */}
            <div className="flex items-center gap-3 mb-4">
                <div className="p-2 rounded-lg bg-gradient-to-br from-indigo-500/20 to-purple-500/20 border border-indigo-500/30">
                    <Zap className="w-5 h-5 text-indigo-400" />
                </div>
                <div>
                    <h3 className="text-lg font-bold text-white">Quick Actions</h3>
                    <p className="text-xs text-gray-500">
                        {selectedIncidentId ? `Context: Incident ${selectedIncidentId}` : 'Operator Commands'}
                    </p>
                </div>
            </div>

            {/* Confirmation Dialog */}
            {confirmAction && (
                <motion.div
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mb-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30"
                >
                    <div className="flex items-center gap-2 mb-2">
                        <AlertCircle className="w-4 h-4 text-amber-400" />
                        <span className="text-sm font-medium text-amber-400">Confirm Action</span>
                    </div>
                    <p className="text-xs text-gray-400 mb-3">
                        Are you sure you want to execute &quot;{confirmAction.label}&quot;?
                    </p>
                    <div className="flex gap-2">
                        <button
                            onClick={() => executeAction(confirmAction)}
                            className="flex-1 py-1.5 px-3 text-xs font-medium rounded-lg bg-amber-500/20 text-amber-400 hover:bg-amber-500/30 transition-colors"
                        >
                            Confirm
                        </button>
                        <button
                            onClick={() => setConfirmAction(null)}
                            className="flex-1 py-1.5 px-3 text-xs font-medium rounded-lg bg-white/5 text-gray-400 hover:bg-white/10 transition-colors"
                        >
                            Cancel
                        </button>
                    </div>
                </motion.div>
            )}

            {/* Actions Grid */}
            <div className="grid grid-cols-2 gap-2">
                {actions.map((action) => {
                    const Icon = action.icon;
                    const isExecuting = executingAction === action.id;

                    return (
                        <motion.button
                            key={action.id}
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                            onClick={() => executeAction(action)}
                            disabled={isExecuting || !!executingAction}
                            className={`relative p-3 rounded-xl border transition-all text-left ${action.bgColor} ${executingAction && executingAction !== action.id ? 'opacity-50' : ''
                                }`}
                        >
                            <div className="flex items-start gap-2">
                                <div className={`p-1.5 rounded-lg bg-white/5`}>
                                    {isExecuting ? (
                                        <RefreshCw className={`w-4 h-4 ${action.color} animate-spin`} />
                                    ) : (
                                        <Icon className={`w-4 h-4 ${action.color}`} />
                                    )}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className="text-xs font-semibold text-white truncate">{action.label}</p>
                                    <p className="text-[10px] text-gray-500 truncate">{action.description}</p>
                                </div>
                            </div>

                            {isExecuting && (
                                <div className="absolute inset-0 flex items-center justify-center bg-black/50 rounded-xl">
                                    <div className="flex items-center gap-2 text-xs text-white">
                                        <RefreshCw className="w-4 h-4 animate-spin" />
                                        Executing...
                                    </div>
                                </div>
                            )}
                        </motion.button>
                    );
                })}
            </div>

            {/* Recent Actions Log */}
            <div className="mt-4 pt-3 border-t border-white/5">
                <p className="text-[10px] text-gray-500 uppercase tracking-wider mb-2">Recent Activity</p>
                <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs text-gray-400">
                        <CheckCircle className="w-3 h-3 text-emerald-400" />
                        <span>Acknowledged warning on sw-access-05</span>
                        <span className="text-gray-600 ml-auto">2m ago</span>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-gray-400">
                        <CheckCircle className="w-3 h-3 text-emerald-400" />
                        <span>Rate limit applied to 10.20.5.0/24</span>
                        <span className="text-gray-600 ml-auto">15m ago</span>
                    </div>
                </div>
            </div>
        </GlassCard>
    );
}

export default QuickActionsPanel;
