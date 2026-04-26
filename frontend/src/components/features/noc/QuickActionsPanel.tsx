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
import { motion, AnimatePresence } from 'framer-motion';
import {
    UserX,
    Gauge,
    Bell,
    RefreshCw,
    ShieldBan,
    Radio,
    CheckCircle,
    AlertCircle,
} from 'lucide-react';
import { useToast } from '@/context/ToastContext';
import { BaseWidget } from '@/components/widgets/base/BaseWidget';
import type { BaseWidgetProps } from '@/types/widget-base';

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

export interface QuickActionsPanelProps extends Partial<BaseWidgetProps> {
    className?: string;
    selectedIncidentId?: string;
}

export function QuickActionsPanel({ 
    className = '', 
    selectedIncidentId,
    config = {},
    id = "quick-actions-panel",
    ..._props
}: QuickActionsPanelProps) {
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
            bgColor: 'bg-[rgba(244,63,94,0.1)] hover:bg-[rgba(244,63,94,0.2)] border-[rgba(244,63,94,0.3)]',
            requiresConfirmation: true,
            action: async () => {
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
            bgColor: 'bg-[rgba(16,185,129,0.1)] hover:bg-[rgba(16,185,129,0.2)] border-[rgba(16,185,129,0.3)]',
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
            bgColor: 'bg-[rgba(79,70,229,0.1)] hover:bg-[rgba(79,70,229,0.2)] border-[rgba(79,70,229,0.3)]',
            action: async () => {
                await new Promise(resolve => setTimeout(resolve, 1500));
            },
        },
    ];

    return (
        <BaseWidget
            id={id}
            title={config.title || "Operator Actions"}
            subtitle={selectedIncidentId ? `Context: Incident ${selectedIncidentId}` : 'Context-aware operator commands'}
            state={{ status: 'idle' }}
            className={className}
            config={{
                ...config,
                colorScheme: 'cyan',
            }}
            {..._props}
        >
            <div className="space-y-4">
                {/* Confirmation Dialog */}
                <AnimatePresence>
                    {confirmAction && (
                        <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 overflow-hidden"
                        >
                            <div className="flex items-center gap-2 mb-2">
                                <AlertCircle className="w-4 h-4 text-amber-400" />
                                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400">Security Clearance Required</span>
                            </div>
                            <p className="text-xs text-gray-400 mb-3 leading-relaxed">
                                Are you sure you want to execute <span className="text-white font-semibold">&quot;{confirmAction.label}&quot;</span>? This action may impact production traffic.
                            </p>
                            <div className="flex gap-2">
                                <button
                                    onClick={() => executeAction(confirmAction)}
                                    className="flex-1 py-1.5 px-3 text-[10px] font-bold uppercase tracking-widest rounded-lg bg-amber-500/20 text-amber-400 hover:bg-amber-500/30 border border-amber-500/20 transition-all"
                                >
                                    Proceed
                                </button>
                                <button
                                    onClick={() => setConfirmAction(null)}
                                    className="flex-1 py-1.5 px-3 text-[10px] font-bold uppercase tracking-widest rounded-lg bg-[rgba(255,255,255,0.05)] text-gray-500 hover:bg-[rgba(255,255,255,0.1)] transition-all"
                                >
                                    Abuse
                                </button>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>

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
                                className={`relative p-2.5 rounded-xl border transition-all text-left ${action.bgColor} ${executingAction && executingAction !== action.id ? 'opacity-[0.4] grayscale' : ''
                                    } group`}
                            >
                                <div className="flex items-start gap-2.5">
                                    <div className={`p-1.5 rounded-lg bg-[rgba(0,0,0,0.2)] group-hover:scale-110 transition-transform`}>
                                        {isExecuting ? (
                                            <RefreshCw className={`w-3.5 h-3.5 ${action.color} animate-spin`} />
                                        ) : (
                                            <Icon className={`w-3.5 h-3.5 ${action.color}`} />
                                        )}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <p className="text-[11px] font-bold text-white truncate leading-none mb-1">{action.label}</p>
                                        <p className="text-[9px] text-gray-500 truncate leading-none">{action.description}</p>
                                    </div>
                                </div>

                                {isExecuting && (
                                    <div className="absolute inset-0 flex items-center justify-center bg-[rgba(0,0,0,0.4)] backdrop-blur-[2px] rounded-xl overflow-hidden">
                                        <div className="absolute inset-x-0 bottom-0 h-0.5 bg-indigo-500 animate-[shimmer_1.5s_infinite]" />
                                    </div>
                                )}
                            </motion.button>
                        );
                    })}
                </div>

                {/* Recent Actions Log */}
                <div className="pt-3 border-t border-[rgba(255,255,255,0.05)]">
                    <p className="text-[9px] text-gray-600 uppercase tracking-widest font-bold mb-2">Audit Trail</p>
                    <div className="space-y-1.5">
                        <div className="flex items-center gap-2 text-[10px] text-gray-500">
                            <CheckCircle className="w-3 h-3 text-[rgba(16,185,129,0.5)]" />
                            <span className="truncate">Ack warnings on <span className="text-gray-400">sw-access-05</span></span>
                            <span className="text-[9px] font-mono text-gray-700 ml-auto shrink-0">2m</span>
                        </div>
                        <div className="flex items-center gap-2 text-[10px] text-gray-500">
                            <CheckCircle className="w-3 h-3 text-[rgba(16,185,129,0.5)]" />
                            <span className="truncate">Rate limit applied to <span className="text-gray-400">10.20.5.0/24</span></span>
                            <span className="text-[9px] font-mono text-gray-700 ml-auto shrink-0">15m</span>
                        </div>
                    </div>
                </div>
            </div>
        </BaseWidget>
    );
}

export default QuickActionsPanel;
