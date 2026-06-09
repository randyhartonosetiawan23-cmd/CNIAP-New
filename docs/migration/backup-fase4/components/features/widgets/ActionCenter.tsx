import React, { memo, useCallback } from 'react';
import { Card } from '@/components/ui/Card';
import { Zap, X, Check, ArrowRight, AlertTriangle } from 'lucide-react';

export interface ActionItem {
    id: string;
    title: string;
    description: string;
    severity: 'critical' | 'warning' | 'info';
    impact: string;
    type: 'remediation' | 'investigation' | 'optimization';
}

interface ActionCenterProps {
    actions: ActionItem[];
    onExecute: (id: string) => void;
    onDismiss: (id: string) => void;
}

const SEVERITY_STYLES = {
    critical: {
        bg: 'bg-[rgba(244,63,94,0.05)] border-[rgba(244,63,94,0.2)] hover:bg-[rgba(244,63,94,0.1)]',
        btn: 'bg-[rgba(244,63,94,0.2)] text-rose-400 hover:bg-[rgba(244,63,94,0.3)]'
    },
    warning: {
        bg: 'bg-amber-500/5 border-amber-500/20 hover:bg-amber-500/10',
        btn: 'bg-amber-500/20 text-amber-400 hover:bg-amber-500/30'
    },
    info: {
        bg: 'bg-blue-500/5 border-blue-500/20 hover:bg-blue-500/10',
        btn: 'bg-blue-500/20 text-blue-400 hover:bg-blue-500/30'
    }
} as const;

// Memoized ActionItem component for performance
const ActionItemCard = memo(function ActionItemCard({
    action,
    onExecute,
    onDismiss
}: {
    action: ActionItem;
    onExecute: (id: string) => void;
    onDismiss: (id: string) => void;
}) {
    const handleExecute = useCallback(() => onExecute(action.id), [onExecute, action.id]);
    const handleDismiss = useCallback(() => onDismiss(action.id), [onDismiss, action.id]);
    const styles = SEVERITY_STYLES[action.severity];

    return (
        <div
            className={`relative group p-3 rounded-xl border transition-all duration-300 ${styles.bg}`}
        >
            <div className="flex items-start justify-between gap-3">
                <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                        {action.severity === 'critical' && <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />}
                        <h4 className="text-sm font-semibold text-gray-200">{action.title}</h4>
                    </div>
                    <p className="text-xs text-gray-400 leading-relaxed mb-2">
                        {action.description}
                    </p>
                    <div className="flex items-center gap-2 text-[10px] font-medium text-gray-500 uppercase tracking-wide">
                        <span>{action.type}</span>
                        <span className="w-1 h-1 rounded-full bg-gray-600" />
                        <span className={action.severity === 'critical' ? 'text-rose-400' : 'text-gray-400'}>
                            {action.impact}
                        </span>
                    </div>
                </div>

                <button
                    onClick={handleDismiss}
                    className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg hover:bg-[rgba(255,255,255,0.1)] text-gray-500 hover:text-white transition-all -mr-1 -mt-1"
                    title="Dismiss"
                >
                    <X className="w-3.5 h-3.5" />
                </button>
            </div>

            <div className="mt-3 pt-2 border-t border-[rgba(255,255,255,0.05)] flex justify-end">
                <button
                    onClick={handleExecute}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${styles.btn}`}
                >
                    Execute Action
                    <ArrowRight className="w-3 h-3" />
                </button>
            </div>
        </div>
    );
});

function ActionCenterComponent({ actions, onExecute, onDismiss }: ActionCenterProps) {
    if (actions.length === 0) {
        return (
            <Card className="p-6 flex flex-col items-center justify-center text-center h-full min-h-50">
                <div className="p-3 rounded-full bg-[rgba(16,185,129,0.1)] mb-3">
                    <Check className="w-6 h-6 text-emerald-400" />
                </div>
                <h3 className="text-white font-medium">All Systems Nominal</h3>
                <p className="text-sm text-gray-500 mt-1">No pending actions required.</p>
            </Card>
        );
    }

    return (
        <Card className="h-full flex flex-col p-1 overflow-hidden">
            <div className="p-3 border-b border-[rgba(255,255,255,0.05)] flex justify-between items-center">
                <h3 className="text-sm font-bold text-gray-100 uppercase tracking-wider flex items-center gap-2">
                    <Zap className="w-4 h-4 text-amber-400" />
                    Recommended Actions
                </h3>
                <span className="px-2 py-0.5 rounded text-[10px] bg-[rgba(255,255,255,0.05)] text-gray-400 border border-[rgba(255,255,255,0.05)] font-mono">
                    {actions.length} PENDING
                </span>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-2 custom-scrollbar">
                {actions.map((action) => (
                    <ActionItemCard
                        key={action.id}
                        action={action}
                        onExecute={onExecute}
                        onDismiss={onDismiss}
                    />
                ))}
            </div>
        </Card>
    );
}

export const ActionCenter = memo(ActionCenterComponent);

