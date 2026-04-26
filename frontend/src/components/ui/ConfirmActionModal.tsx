"use client";

/**
 * CNIAP Confirm Action Modal
 * Enterprise-grade confirmation for dangerous operations
 *
 * Required for:
 * - CoA mass operations
 * - XDP block rules
 * - Config deployments
 * - Policy apply
 * - User disconnection
 *
 * Features:
 * - Impact preview
 * - Multi-step confirmation
 * - Audit trail automatic
 * - Rollback information
 */

import { cn } from "@/lib/utils";
import { AnimatePresence, motion } from "framer-motion";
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
    X,
    Zap,
} from "lucide-react";
import React, { useCallback, useMemo, useState } from "react";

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

// Legacy config interface for backwards compatibility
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

// New direct props interface
export interface ConfirmActionModalProps {
    isOpen: boolean;
    onClose: () => void;
    // Can use either config object OR direct props
    config?: ConfirmActionConfig;
    // Direct props (alternative to config)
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
    buttonColor: string;
}> = {
    info: {
        icon: Info,
        color: "text-blue-400",
        bgColor: "bg-blue-500/10",
        borderColor: "border-blue-500/30",
        buttonColor: "bg-blue-600 hover:bg-blue-500",
    },
    warning: {
        icon: AlertTriangle,
        color: "text-amber-400",
        bgColor: "bg-amber-500/10",
        borderColor: "border-amber-500/30",
        buttonColor: "bg-amber-600 hover:bg-amber-500",
    },
    danger: {
        icon: AlertTriangle,
        color: "text-orange-400",
        bgColor: "bg-orange-500/10",
        borderColor: "border-orange-500/30",
        buttonColor: "bg-orange-600 hover:bg-orange-500",
    },
    critical: {
        icon: Ban,
        color: "text-red-400",
        bgColor: "bg-red-500/10",
        borderColor: "border-red-500/30",
        buttonColor: "bg-red-600 hover:bg-red-500",
    },
};

// =============================================================================
// SUB-COMPONENTS
// =============================================================================

interface ImpactPreviewProps {
    items: ImpactItem[];
}

const ImpactPreview: React.FC<ImpactPreviewProps> = ({ items }) => {
    return (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-4 rounded-lg bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.1)]">
            {items.map((item, idx) => {
                const itemSeverity = item.severity || "info";
                const config = severityConfig[itemSeverity];

                return (
                    <div key={idx} className="text-center">
                        <p className={cn("text-2xl font-bold font-mono", config.color)}>
                            {typeof item.value === "number" ? item.value.toLocaleString() : item.value}
                        </p>
                        <p className="text-xs text-gray-500 uppercase tracking-wide mt-1">{item.label}</p>
                    </div>
                );
            })}
        </div>
    );
};

interface AffectedItemsListProps {
    items: string[];
    maxVisible?: number;
}

const AffectedItemsList: React.FC<AffectedItemsListProps> = ({ items, maxVisible = 5 }) => {
    const [showAll, setShowAll] = useState(false);
    const visibleItems = showAll ? items : items.slice(0, maxVisible);
    const hiddenCount = items.length - maxVisible;

    return (
        <div className="space-y-2">
            <p className="text-sm font-medium text-gray-400">Affected Items ({items.length})</p>
            <div className="p-3 rounded-lg bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.1)] max-h-48 overflow-y-auto">
                <ul className="space-y-1">
                    {visibleItems.map((item, idx) => (
                        <li key={idx} className="flex items-center gap-2 text-sm text-gray-300">
                            <ChevronRight className="w-3 h-3 text-gray-600 shrink-0" />
                            <span className="font-mono truncate">{item}</span>
                        </li>
                    ))}
                </ul>
                {!showAll && hiddenCount > 0 && (
                    <button
                        onClick={() => setShowAll(true)}
                        className="mt-2 text-xs text-blue-400 hover:text-blue-300 transition-colors"
                    >
                        + {hiddenCount} more items
                    </button>
                )}
            </div>
        </div>
    );
};

interface RollbackInfoCardProps {
    rollback: RollbackInfo;
}

const RollbackInfoCard: React.FC<RollbackInfoCardProps> = ({ rollback }) => {
    if (!rollback.available) {
        return (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-amber-500/5 border border-amber-500/20">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <p className="text-xs text-amber-400">
                    No automatic rollback available. Please ensure you have a manual backup before proceeding.
                </p>
            </div>
        );
    }

    return (
        <div className="flex items-start gap-3 p-3 rounded-lg bg-[rgba(16,185,129,0.05)] border border-[rgba(16,185,129,0.2)]">
            <RotateCcw className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <div>
                <p className="text-sm font-medium text-emerald-400">Rollback Available</p>
                <p className="text-xs text-gray-500 mt-1">{rollback.description || rollback.method}</p>
                {rollback.snapshotId && (
                    <p className="text-[10px] text-gray-600 mt-1 font-mono">
                        Snapshot: {rollback.snapshotId}
                    </p>
                )}
                {rollback.estimatedTime && (
                    <p className="text-[10px] text-gray-500 mt-1">
                        Estimated time: {rollback.estimatedTime}
                    </p>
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
    // Direct props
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

    // Merge config with direct props (direct props take precedence)
    const resolvedConfig = useMemo(() => ({
        title: directTitle || config?.title || "Confirm Action",
        subtitle: directSubtitle || config?.subtitle || "",
        severity: directSeverity || config?.severity || "warning" as ActionSeverity,
        icon: directIcon || config?.icon,
        confirmButtonText: actionLabel || config?.confirmButtonText || "Confirm",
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
            { label: "Duration", value: impact.estimatedDuration },
        ] : config?.impactPreview,
        auditInfo: config?.auditInfo,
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
            setError(err instanceof Error ? err.message : "Operation failed");
            setStep("confirm");
        }
    }, [resolvedConfig, isConfirmationValid, onClose]);

    const handleClose = useCallback(() => {
        if (step === "executing") return; // Can't close while executing
        resolvedConfig.onCancel?.();
        onClose();
        setStep("preview");
        setTypedConfirmation("");
        setError(null);
    }, [resolvedConfig, onClose, step]);

    return (
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[rgba(0,0,0,0.6)] backdrop-blur-sm"
                    onClick={handleClose}
                >
                    <motion.div
                        initial={{ scale: 0.95, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0.95, opacity: 0 }}
                        onClick={(e) => e.stopPropagation()}
                        className={cn(
                            "w-full max-w-lg rounded-2xl border bg-(--color-background) shadow-2xl overflow-hidden",
                            severityConf.borderColor
                        )}
                    >
                        {/* Header */}
                        <div className={cn("flex items-center justify-between p-4 border-b border-[rgba(255,255,255,0.1)]", severityConf.bgColor)}>
                            <div className="flex items-center gap-3">
                                <div className={cn("p-2 rounded-lg", severityConf.bgColor)}>
                                    <Icon className={cn("w-5 h-5", severityConf.color)} />
                                </div>
                                <div>
                                    <h2 className="text-lg font-bold text-white">{resolvedConfig.title}</h2>
                                    <p className="text-sm text-gray-400">{resolvedConfig.subtitle}</p>
                                </div>
                            </div>
                            <button
                                onClick={handleClose}
                                disabled={step === "executing"}
                                className="p-1.5 rounded-lg hover:bg-[rgba(255,255,255,0.1)] text-gray-400 hover:text-white transition-colors disabled:opacity-[0.5]"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Content */}
                        <div className="p-6 space-y-4">
                            {step === "complete" ? (
                                <div className="flex flex-col items-center py-8">
                                    <CheckCircle2 className="w-16 h-16 text-emerald-400 mb-4" />
                                    <p className="text-lg font-semibold text-white">Operation Complete</p>
                                    <p className="text-sm text-gray-400 mt-1">Action has been executed successfully</p>
                                </div>
                            ) : step === "executing" ? (
                                <div className="flex flex-col items-center py-8">
                                    <Loader2 className="w-12 h-12 text-blue-400 animate-spin mb-4" />
                                    <p className="text-lg font-semibold text-white">Executing...</p>
                                    <p className="text-sm text-gray-400 mt-1">Please wait while the operation completes</p>
                                </div>
                            ) : (
                                <>
                                    {/* Impact Preview */}
                                    {resolvedConfig.impactPreview && resolvedConfig.impactPreview.length > 0 && (
                                        <div>
                                            <p className="text-sm font-medium text-gray-400 mb-2">Impact Preview</p>
                                            <ImpactPreview items={resolvedConfig.impactPreview} />
                                        </div>
                                    )}

                                    {/* Affected Items */}
                                    {resolvedConfig.affectedItems && resolvedConfig.affectedItems.length > 0 && (
                                        <AffectedItemsList items={resolvedConfig.affectedItems} />
                                    )}

                                    {/* Rollback Info */}
                                    {resolvedConfig.rollback && <RollbackInfoCard rollback={resolvedConfig.rollback} />}

                                    {/* Typed Confirmation */}
                                    {step === "confirm" && resolvedConfig.requiresTypedConfirmation && (
                                        <div className="space-y-2">
                                            <p className="text-sm text-gray-400">
                                                Type <span className="font-mono text-white font-bold">{resolvedConfig.confirmationText || "confirm"}</span> to proceed:
                                            </p>
                                            <input
                                                type="text"
                                                value={typedConfirmation}
                                                onChange={(e) => setTypedConfirmation(e.target.value)}
                                                className="w-full px-4 py-2 rounded-lg bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.1)] text-white font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                                                placeholder={resolvedConfig.confirmationText || "confirm"}
                                                autoFocus
                                            />
                                        </div>
                                    )}

                                    {/* Error Message */}
                                    {error && (
                                        <div className="flex items-start gap-2 p-3 rounded-lg bg-red-500/10 border border-red-500/30">
                                            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                                            <div>
                                                <p className="text-sm font-medium text-red-400">Operation Failed</p>
                                                <p className="text-xs text-gray-400 mt-1">{error}</p>
                                            </div>
                                        </div>
                                    )}

                                    {/* Audit Trail Notice */}
                                    <div className="flex items-center gap-2 p-2 rounded bg-[rgba(255,255,255,0.02)] text-[10px] text-gray-500">
                                        <History className="w-3 h-3" />
                                        <span>This action will be logged in the audit trail</span>
                                    </div>
                                </>
                            )}
                        </div>

                        {/* Footer */}
                        {step !== "complete" && step !== "executing" && (
                            <div className="flex items-center justify-between p-4 border-t border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.01)]">
                                <button
                                    onClick={handleClose}
                                    className="px-4 py-2 rounded-lg text-sm font-medium text-gray-400 hover:text-white hover:bg-[rgba(255,255,255,0.05)] transition-colors"
                                >
                                    {resolvedConfig.cancelButtonText || "Cancel"}
                                </button>

                                {step === "preview" ? (
                                    <button
                                        onClick={() => setStep("confirm")}
                                        className={cn(
                                            "flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white transition-colors",
                                            severityConf.buttonColor
                                        )}
                                    >
                                        Continue
                                        <ArrowRight className="w-4 h-4" />
                                    </button>
                                ) : (
                                    <button
                                        onClick={handleConfirm}
                                        disabled={!isConfirmationValid}
                                        className={cn(
                                            "flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white transition-colors disabled:opacity-[0.5] disabled:cursor-not-allowed",
                                            severityConf.buttonColor
                                        )}
                                    >
                                        <Zap className="w-4 h-4" />
                                        {resolvedConfig.confirmButtonText || "Execute"}
                                    </button>
                                )}
                            </div>
                        )}
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};

export default ConfirmActionModal;
