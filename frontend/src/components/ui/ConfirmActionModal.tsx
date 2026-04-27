"use client";

/**
 * CNIAP Confirm Action Modal (Unified via Dialog)
 * Enterprise-grade confirmation for dangerous operations
 */

import { cn } from "@/lib/utils";
import {
    AlertTriangle,
    ArrowRight,
    Ban,
    CheckCircle2,
    ChevronRight,
    History,
    Info,
    Loader2,
    RotateCcw,
    Zap,
} from "lucide-react";
import React, { useCallback, useMemo, useState } from "react";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";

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
        icon: Info,
        color: "text-blue-400",
        bgColor: "bg-blue-500/10",
        borderColor: "border-blue-500/30",
        variant: "secondary",
    },
    warning: {
        icon: AlertTriangle,
        color: "text-amber-400",
        bgColor: "bg-amber-500/10",
        borderColor: "border-amber-500/30",
        variant: "default",
    },
    danger: {
        icon: AlertTriangle,
        color: "text-orange-400",
        bgColor: "bg-orange-500/10",
        borderColor: "border-orange-500/30",
        variant: "default",
    },
    critical: {
        icon: Ban,
        color: "text-red-400",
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
            <div className="flex items-center gap-3 p-4 rounded-xl bg-amber-500/5 border border-amber-500/20">
                <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0" />
                <p className="text-xs text-amber-500/90 font-medium leading-relaxed">
                    No automatic rollback available. Ensure a manual database/config backup exists before proceeding.
                </p>
            </div>
        );
    }

    return (
        <div className="flex items-start gap-4 p-4 rounded-xl bg-emerald-500/5 border border-emerald-500/20">
            <RotateCcw className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
            <div className="space-y-1">
                <p className="text-sm font-black text-emerald-500 uppercase tracking-tight">Safety Net Active</p>
                <p className="text-xs text-muted-foreground leading-relaxed">{rollback.description || rollback.method}</p>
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
            <DialogContent className={cn("sm:max-w-xl p-0 overflow-hidden border-white/5 bg-surface-subtle/95 backdrop-blur-2xl shadow-2xl")}>
                <DialogHeader className={cn("p-6 pb-4 border-b border-white/5", severityConf.bgColor)}>
                    <div className="flex items-center gap-4">
                        <div className={cn("p-3 rounded-2xl shadow-lg ring-1 ring-white/10", severityConf.bgColor)}>
                            <Icon className={cn("w-6 h-6", severityConf.color)} />
                        </div>
                        <div className="space-y-1">
                            <DialogTitle className="text-2xl font-black tracking-tight text-white uppercase">{resolvedConfig.title}</DialogTitle>
                            <DialogDescription className="text-xs text-muted-foreground font-bold uppercase tracking-widest">{resolvedConfig.subtitle}</DialogDescription>
                        </div>
                    </div>
                </DialogHeader>

                <div className="p-6 space-y-6">
                    {step === "complete" ? (
                        <div className="flex flex-col items-center py-12 space-y-4">
                            <div className="p-4 rounded-full bg-emerald-500/20 ring-4 ring-emerald-500/10">
                                <CheckCircle2 className="w-12 h-12 text-emerald-400" />
                            </div>
                            <div className="text-center">
                                <h3 className="text-xl font-black text-white uppercase tracking-tight">Synchronization Success</h3>
                                <p className="text-sm text-muted-foreground mt-2">Action propagated successfully across all target nodes.</p>
                            </div>
                        </div>
                    ) : step === "executing" ? (
                        <div className="flex flex-col items-center py-12 space-y-4">
                            <div className="relative">
                                <Loader2 className="w-16 h-16 text-primary animate-spin" />
                                <div className="absolute inset-0 flex items-center justify-center">
                                    <Zap className="w-6 h-6 text-primary animate-pulse" />
                                </div>
                            </div>
                            <div className="text-center">
                                <h3 className="text-xl font-black text-white uppercase tracking-tight">Executing Orchestration</h3>
                                <p className="text-sm text-muted-foreground mt-2 font-medium">Communicating with backend domains... Please remain connected.</p>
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
                                <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 space-y-4">
                                    <div className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-muted-foreground">
                                        <Zap className="w-3 h-3 text-primary" />
                                        Safety Lock Engaged
                                    </div>
                                    <p className="text-sm text-foreground/80 leading-relaxed">
                                        This is a high-impact operation. Type <span className="font-mono text-primary font-black px-1.5 py-0.5 rounded bg-primary/10">{resolvedConfig.confirmationText || "confirm"}</span> below to authorize:
                                    </p>
                                    <input
                                        type="text"
                                        value={typedConfirmation}
                                        onChange={(e) => setTypedConfirmation(e.target.value)}
                                        className="w-full h-12 px-4 rounded-xl bg-surface-base border border-white/10 text-white font-mono focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all text-lg tracking-widest uppercase"
                                        placeholder={(resolvedConfig.confirmationText || "confirm").toUpperCase()}
                                        autoFocus
                                    />
                                </div>
                            )}

                            {error && (
                                <div className="flex items-start gap-4 p-4 rounded-xl bg-red-500/5 border border-red-500/20">
                                    <AlertTriangle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
                                    <div className="space-y-1">
                                        <p className="text-sm font-black text-red-500 uppercase tracking-tight">Orchestration Error</p>
                                        <p className="text-xs text-muted-foreground leading-relaxed font-medium">{error}</p>
                                    </div>
                                </div>
                            )}

                            <div className="flex items-center gap-3 p-3 rounded-xl bg-white/[0.02] border border-white/5">
                                <History className="w-4 h-4 text-muted-foreground" />
                                <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Audit Trail Persistence Enabled</span>
                            </div>
                        </>
                    )}
                </div>

                {step !== "complete" && step !== "executing" && (
                    <DialogFooter className="p-6 pt-0 sm:justify-between border-t border-white/5 mt-4 bg-white/[0.01]">
                        <Button
                            variant="ghost"
                            onClick={onClose}
                            className="h-11 rounded-xl text-xs font-black uppercase tracking-widest"
                        >
                            {resolvedConfig.cancelButtonText || "Cancel"}
                        </Button>

                        {step === "preview" ? (
                            <Button
                                onClick={() => setStep("confirm")}
                                className={cn("h-11 px-8 rounded-xl text-xs font-black uppercase tracking-widest shadow-xl transition-all hover:scale-105 active:scale-95")}
                                variant={severityConf.variant}
                            >
                                Continue to Verification
                                <ArrowRight className="w-4 h-4 ml-2" />
                            </Button>
                        ) : (
                            <Button
                                onClick={handleConfirm}
                                disabled={!isConfirmationValid}
                                className={cn("h-11 px-8 rounded-xl text-xs font-black uppercase tracking-widest shadow-xl transition-all hover:scale-105 active:scale-95 shadow-primary/20")}
                                variant={severityConf.variant}
                            >
                                <Zap className="w-4 h-4 mr-2 fill-current" />
                                {resolvedConfig.confirmButtonText || "Execute Command"}
                            </Button>
                        )}
                    </DialogFooter>
                )}
            </DialogContent>
        </Dialog>
    );
};

export default ConfirmActionModal;
