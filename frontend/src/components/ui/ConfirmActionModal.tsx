"use client";

/**
 * CNIAP Confirm Action Modal (Unified via Dialog)
 * Enterprise-grade confirmation for dangerous operations
 */

import { cn } from "@/lib/utils";
import {
    WarningAlt,
    CheckmarkOutline,
    ChevronRight,
    RecentlyViewed,
    Information,
    Renew,
    Undo,
    TrashCan,
    Lightning,
} from "@carbon/icons-react";
import React, { useCallback, useMemo, useState } from "react";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/Dialog";

// =============================================================================
// TYPES
// =============================================================================

export type ActionSeverity = "info" | "warning" | "danger" | "critical";

interface ImpactItem {
    label: string;
    value: string | number;
    type?: "users" | "devices" | "policies" | "sessions" | "bandwidth";
    severity?: ActionSeverity;
}

interface RollbackInfo {
    available: boolean;
    snapshotId?: string;
    createdAt?: string;
    description?: string;
    method?: string;
    estimatedTime?: string;
}

interface AuditInfo {
    action: string;
    performer: string;
    timestamp: string;
    reason?: string;
}

interface AffectedItemInfo {
    id: string;
    name: string;
    type?: "user" | "policy" | "device" | "session";
    impact?: string;
}

interface ImpactInfo {
    scope: string;
    affectedItems: number;
    estimatedDuration: string;
}

interface ConfirmActionConfig {
    title: string;
    subtitle: string;
    severity: ActionSeverity;
    icon?: React.ElementType;
    impactPreview?: ImpactItem[];
    affectedItems?: string[];
    requiresTypedConfirmation?: boolean;
    confirmationText?: string;
    confirmButtonText?: string;
    cancelButtonText?: string;
    rollback?: RollbackInfo;
    auditInfo?: AuditInfo;
    onConfirm: () => Promise<void> | void;
    onCancel?: () => void;
}

export interface ConfirmActionModalProps {
    isOpen: boolean;
    onClose: () => void;
    config?: ConfirmActionConfig;
    title?: string;
    subtitle?: string;
    severity?: ActionSeverity;
    icon?: React.ElementType;
    actionLabel?: string;
    onConfirm?: () => Promise<void> | void;
    impact?: ImpactInfo;
    affectedItems?: AffectedItemInfo[];
    rollbackInfo?: RollbackInfo;
    requireTypedConfirmation?: boolean;
    confirmationText?: string;
}

// =============================================================================
// CONFIGURATION
// =============================================================================

const severityConfig: Record<ActionSeverity, {
    icon: React.ElementType;
    color: string;
    bgColor: string;
    borderColor: string;
    variant: "default" | "destructive" | "outline" | "ghost" | "link" | "secondary";
}> = {
    info: {
        icon: Information,
        color: "text-blue-400",
        bgColor: "bg-blue-500/10",
        borderColor: "border-blue-500/30",
        variant: "secondary",
    },
    warning: {
        icon: WarningAlt,
        color: "text-amber-400",
        bgColor: "bg-amber-500/10",
        borderColor: "border-amber-500/30",
        variant: "default",
    },
    danger: {
        icon: WarningAlt,
        color: "text-orange-400",
        bgColor: "bg-orange-500/10",
        borderColor: "border-orange-500/30",
        variant: "default",
    },
    critical: {
        icon: TrashCan,
        color: "text-red-500",
        bgColor: "bg-red-500/10",
        borderColor: "border-red-500/30",
        variant: "destructive",
    },
};

// =============================================================================
// SUB-COMPONENTS
// =============================================================================

const ImpactPreview: React.FC<{ items: ImpactItem[] }> = ({ items }) => (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-4 rounded-lg bg-surface-subtle/30 border border-white/5">
        {items.map((item, idx) => {
            const itemSeverity = item.severity || "info";
            const config = severityConfig[itemSeverity];
            return (
                <div key={idx} className="text-center">
                    <p className={cn("text-2xl font-black tracking-tight", config.color)}>
                        {typeof item.value === "number" ? item.value.toLocaleString() : item.value}
                    </p>
                    <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-widest mt-1">{item.label}</p>
                </div>
            );
        })}
    </div>
);

const AffectedItemsList: React.FC<{ items: string[], maxVisible?: number }> = ({ items, maxVisible = 5 }) => {
    const [showAll, setShowAll] = useState(false);
    const visibleItems = showAll ? items : items.slice(0, maxVisible);
    const hiddenCount = items.length - maxVisible;

    return (
        <div className="space-y-2">
            <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Affected Entities ({items.length})</p>
            <div className="p-3 rounded-xl bg-surface-subtle/20 border border-white/5 max-h-48 overflow-y-auto">
                <ul className="space-y-1.5">
                    {visibleItems.map((item, idx) => (
                        <li key={idx} className="flex items-center gap-2 text-xs font-medium text-foreground/80">
                            <ChevronRight className="w-3 h-3 text-muted-foreground shrink-0" />
                            <span className="font-mono truncate">{item}</span>
                        </li>
                    ))}
                </ul>
                {!showAll && hiddenCount > 0 && (
                    <button
                        onClick={() => setShowAll(true)}
                        className="mt-3 text-[10px] font-black uppercase tracking-widest text-primary hover:text-primary/80 transition-colors"
                    >
                        + {hiddenCount} more entities
                    </button>
                )}
            </div>
        </div>
    );
};

const RollbackInfoCard: React.FC<{ rollback: RollbackInfo }> = ({ rollback }) => {
    if (!rollback.available) {
        return (
            <div className="flex items-center gap-3 p-4 rounded-sm bg-amber-500/5 border border-amber-500/20">
                <WarningAlt size={20} className="text-amber-500 shrink-0" />
                <p className="text-xs text-amber-500/90 font-medium leading-relaxed">
                    No automatic rollback available. Ensure a manual database/config backup exists before proceeding.
                </p>
            </div>
        );
    }

    return (
        <div className="flex items-start gap-4 p-4 rounded-sm bg-emerald-500/5 border border-emerald-500/20">
            <Undo size={20} className="text-emerald-500 shrink-0 mt-0.5" />
            <div className="space-y-1">
                <p className="text-[11px] font-black text-emerald-500 uppercase tracking-tight">Safety Net Active</p>
                <p className="text-xs text-zinc-400 leading-relaxed">{rollback.description || rollback.method}</p>
                {rollback.snapshotId && (
                    <div className="flex items-center gap-2 mt-2 px-2 py-1 rounded bg-emerald-500/10 w-fit">
                        <span className="text-[9px] font-black text-emerald-500 uppercase tracking-widest">Snapshot ID:</span>
                        <code className="text-[9px] text-emerald-400 font-mono">{rollback.snapshotId}</code>
                    </div>
                )}
            </div>
        </div>
    );
};

// =============================================================================
// MAIN COMPONENT
// =============================================================================

export const ConfirmActionModal: React.FC<ConfirmActionModalProps> = ({
    isOpen,
    onClose,
    config,
    title: directTitle,
    subtitle: directSubtitle,
    severity: directSeverity,
    icon: directIcon,
    actionLabel,
    onConfirm: directOnConfirm,
    impact,
    affectedItems: directAffectedItems,
    rollbackInfo,
    requireTypedConfirmation: directRequireTyped,
    confirmationText: directConfirmationText,
}) => {
    const [step, setStep] = useState<"preview" | "confirm" | "executing" | "complete">("preview");
    const [typedConfirmation, setTypedConfirmation] = useState("");
    const [error, setError] = useState<string | null>(null);

    const resolvedConfig = useMemo(() => ({
        title: directTitle || config?.title || "Confirm Action",
        subtitle: directSubtitle || config?.subtitle || "Verification required for system modification.",
        severity: directSeverity || config?.severity || "warning" as ActionSeverity,
        icon: directIcon || config?.icon,
        confirmButtonText: actionLabel || config?.confirmButtonText || "Execute Action",
        requiresTypedConfirmation: directRequireTyped ?? config?.requiresTypedConfirmation ?? false,
        confirmationText: directConfirmationText || config?.confirmationText || "confirm",
        cancelButtonText: config?.cancelButtonText || "Cancel",
        onConfirm: directOnConfirm || config?.onConfirm || (() => { }),
        onCancel: config?.onCancel,
        rollback: rollbackInfo || config?.rollback,
        affectedItems: directAffectedItems?.map(item => item.name) || config?.affectedItems,
        impactPreview: impact ? [
            { label: "Scope", value: impact.scope },
            { label: "Affected", value: impact.affectedItems },
            { label: "Timeframe", value: impact.estimatedDuration },
        ] : config?.impactPreview,
    }), [
        directTitle, directSubtitle, directSeverity, directIcon, actionLabel,
        directRequireTyped, directConfirmationText, directOnConfirm, impact,
        directAffectedItems, rollbackInfo, config
    ]);

    const severityConf = severityConfig[resolvedConfig.severity];
    const Icon = resolvedConfig.icon || severityConf.icon;

    const isConfirmationValid = !resolvedConfig.requiresTypedConfirmation ||
        typedConfirmation.toLowerCase() === (resolvedConfig.confirmationText || "confirm").toLowerCase();

    const handleConfirm = useCallback(async () => {
        if (!isConfirmationValid) return;
        setStep("executing");
        setError(null);
        try {
            await resolvedConfig.onConfirm();
            setStep("complete");
            setTimeout(() => {
                onClose();
                setStep("preview");
                setTypedConfirmation("");
            }, 2000);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Orchestration engine failure");
            setStep("confirm");
        }
    }, [resolvedConfig, isConfirmationValid, onClose]);

    const handleOpenChange = (open: boolean) => {
        if (!open) {
            if (step === "executing") return;
            resolvedConfig.onCancel?.();
            onClose();
            setStep("preview");
            setTypedConfirmation("");
            setError(null);
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={handleOpenChange}>
            <DialogContent className={cn("sm:max-w-[400px] p-0 overflow-hidden border-zinc-800/80 bg-[#111113] shadow-2xl rounded-none")}>
                {/* ── HEADER ─────────────────────────────────────────── */}
                <DialogHeader className="px-5 pt-5 pb-0">
                    <div className="flex items-start gap-3">
                        {/* Compact severity indicator */}
                        <div className={cn(
                            "flex-shrink-0 flex items-center justify-center w-8 h-8 border",
                            severityConf.bgColor, severityConf.borderColor
                        )}>
                            <Icon size={16} className={cn(severityConf.color)} />
                        </div>
                        <div className="flex flex-col gap-0.5 pt-0.5 flex-1 min-w-0">
                            <DialogTitle className="text-[13px] font-bold text-zinc-100 tracking-tight leading-tight">
                                {resolvedConfig.title}
                            </DialogTitle>
                            <DialogDescription className="text-[11px] text-zinc-500 leading-relaxed">
                                {resolvedConfig.subtitle}
                            </DialogDescription>
                        </div>
                    </div>
                </DialogHeader>

                {/* ── BODY ───────────────────────────────────────────── */}
                <div className="px-5 pt-4 pb-5 space-y-3">
                    {step === "complete" ? (
                        <div className="flex items-center gap-3 py-4 border border-emerald-500/20 bg-emerald-500/5 px-4">
                            <CheckmarkOutline size={20} className="text-emerald-400 shrink-0" />
                            <div>
                                <p className="text-[12px] font-bold text-emerald-400 uppercase tracking-tight">Completed</p>
                                <p className="text-[11px] text-zinc-500 mt-0.5">Action propagated to all nodes.</p>
                            </div>
                        </div>
                    ) : step === "executing" ? (
                        <div className="flex items-center gap-3 py-4 border border-blue-500/20 bg-blue-500/5 px-4">
                            <Renew size={16} className="text-blue-500 animate-spin shrink-0" />
                            <div>
                                <p className="text-[12px] font-bold text-blue-400 uppercase tracking-tight">Executing</p>
                                <p className="text-[11px] text-zinc-500 mt-0.5">Communicating with backend domains...</p>
                            </div>
                        </div>
                    ) : (
                        <>
                            {resolvedConfig.impactPreview && resolvedConfig.impactPreview.length > 0 && (
                                <ImpactPreview items={resolvedConfig.impactPreview} />
                            )}

                            {resolvedConfig.affectedItems && resolvedConfig.affectedItems.length > 0 && (
                                <AffectedItemsList items={resolvedConfig.affectedItems} />
                            )}

                            {resolvedConfig.rollback && <RollbackInfoCard rollback={resolvedConfig.rollback} />}

                            {step === "confirm" && resolvedConfig.requiresTypedConfirmation && (
                                <div className="border border-zinc-800 bg-zinc-900/40 p-3 space-y-2.5">
                                    <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-zinc-500">
                                        <Lightning size={12} className="text-amber-500" />
                                        Safety Lock
                                    </div>
                                    <p className="text-[11px] text-zinc-400 leading-relaxed">
                                        Type{" "}
                                        <code className="font-mono text-amber-400 font-bold px-1 py-0.5 bg-amber-500/10 border border-amber-500/20 text-[10px]">
                                            {resolvedConfig.confirmationText || "confirm"}
                                        </code>{" "}
                                        to authorize:
                                    </p>
                                    <input
                                        type="text"
                                        value={typedConfirmation}
                                        onChange={(e) => setTypedConfirmation(e.target.value)}
                                        className="w-full h-8 px-3 bg-zinc-950 border border-zinc-700 text-zinc-100 font-mono text-[12px] tracking-widest uppercase focus:outline-none focus:border-amber-500/50 transition-none placeholder:text-zinc-700"
                                        placeholder={(resolvedConfig.confirmationText || "confirm").toUpperCase()}
                                        autoFocus
                                    />
                                </div>
                            )}

                            {error && (
                                <div className="flex items-start gap-3 p-3 border border-red-500/20 bg-red-500/5">
                                    <WarningAlt size={14} className="text-red-500 shrink-0 mt-0.5" />
                                    <div>
                                        <p className="text-[10px] font-black text-red-500 uppercase tracking-tight">Error</p>
                                        <p className="text-[11px] text-zinc-400 mt-0.5 leading-relaxed">{error}</p>
                                    </div>
                                </div>
                            )}

                            {/* Audit trail — compact inline indicator */}
                            <div className="flex items-center gap-2 pt-1">
                                <RecentlyViewed size={12} className="text-zinc-700" />
                                <span className="text-[10px] text-zinc-700 uppercase tracking-widest font-bold">Audit Trail Active</span>
                            </div>
                        </>
                    )}
                </div>

                {/* ── FOOTER ─────────────────────────────────────────── */}
                {step !== "complete" && step !== "executing" && (
                    <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-zinc-800/60 bg-zinc-950/40">
                        <button
                            onClick={onClose}
                            className="h-7 px-4 text-[11px] font-semibold text-zinc-400 hover:text-zinc-200 border border-zinc-800 hover:border-zinc-700 bg-transparent transition-none"
                        >
                            {resolvedConfig.cancelButtonText || "Cancel"}
                        </button>

                        {step === "preview" ? (
                            <button
                                onClick={() => setStep("confirm")}
                                className={cn(
                                    "h-7 px-4 text-[11px] font-bold transition-none border",
                                    severityConf.variant === "destructive"
                                        ? "border-red-500/40 text-red-400 hover:bg-red-500/10 bg-transparent"
                                        : "border-zinc-700 text-zinc-200 hover:bg-zinc-800 bg-transparent"
                                )}
                            >
                                Continue →
                            </button>
                        ) : (
                            <button
                                onClick={handleConfirm}
                                disabled={!isConfirmationValid}
                                className={cn(
                                    "h-7 px-4 text-[11px] font-bold transition-none border",
                                    isConfirmationValid
                                        ? severityConf.variant === "destructive"
                                            ? "bg-red-600/90 border-red-600 text-white hover:bg-red-600"
                                            : "bg-blue-600 border-blue-600 text-white hover:bg-blue-700"
                                        : "bg-transparent border-zinc-800 text-zinc-700 cursor-not-allowed"
                                )}
                            >
                                {resolvedConfig.confirmButtonText || "Confirm"}
                            </button>
                        )}
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
};

export default ConfirmActionModal;
