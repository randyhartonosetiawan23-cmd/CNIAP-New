"use client";

import { AlertCircle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import type { ReactNode } from "react";
import React, { createContext, useCallback, useContext, useState } from "react";

// ==============================================================================
// TYPES
// ==============================================================================

type ToastType = "success" | "error" | "warning" | "info";

/** Default durations (ms) — single source for operational consistency */
export const TOAST_DURATIONS = {
    default: 5000,
    error: 8000,
    warning: 6000,
    success: 5000,
    info: 5000,
} as const;

interface Toast {
    id: string;
    type: ToastType;
    title: string;
    message?: string;
    requestId?: string;
    duration?: number;
}

interface ToastContextType {
    toasts: Toast[];
    showToast: (toast: Omit<Toast, "id">) => void;
    showSuccess: (title: string, message?: string) => void;
    showError: (title: string, message?: string, requestId?: string) => void;
    showWarning: (title: string, message?: string) => void;
    showInfo: (title: string, message?: string) => void;
    dismissToast: (id: string) => void;
}

// ==============================================================================
// CONTEXT
// ==============================================================================

const ToastContext = createContext<ToastContextType | null>(null);

export function useToast() {
    const context = useContext(ToastContext);
    if (!context) {
        throw new Error("useToast must be used within a ToastProvider");
    }
    return context;
}

// ==============================================================================
// PROVIDER
// ==============================================================================

export function ToastProvider({ children }: { children: ReactNode }) {
    const [toasts, setToasts] = useState<Toast[]>([]);

    const dismissToast = useCallback((id: string) => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
    }, []);

    const showToast = useCallback(
        (toast: Omit<Toast, "id">) => {
            const id = `toast-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
            const duration = toast.duration ?? TOAST_DURATIONS.default;

            setToasts((prev) => [...prev, { ...toast, id }]);

            if (duration > 0) {
                setTimeout(() => dismissToast(id), duration);
            }
        },
        [dismissToast]
    );

    const showSuccess = useCallback(
        (title: string, message?: string) => {
            showToast({ type: "success", title, message, duration: TOAST_DURATIONS.success });
        },
        [showToast]
    );

    const showError = useCallback(
        (title: string, message?: string, requestId?: string) => {
            showToast({ type: "error", title, message, requestId, duration: TOAST_DURATIONS.error });
        },
        [showToast]
    );

    const showWarning = useCallback(
        (title: string, message?: string) => {
            showToast({ type: "warning", title, message, duration: TOAST_DURATIONS.warning });
        },
        [showToast]
    );

    const showInfo = useCallback(
        (title: string, message?: string) => {
            showToast({ type: "info", title, message, duration: TOAST_DURATIONS.info });
        },
        [showToast]
    );

    const value = React.useMemo(
        () => ({
            toasts,
            showToast,
            showSuccess,
            showError,
            showWarning,
            showInfo,
            dismissToast,
        }),
        [toasts, showToast, showSuccess, showError, showWarning, showInfo, dismissToast]
    );

    return (
        <ToastContext.Provider value={value}>
            {children}
            <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        </ToastContext.Provider>
    );
}

// ==============================================================================
// TOAST COMPONENTS
// ==============================================================================

const toastStyles: Record<ToastType, { bg: string; border: string; icon: typeof CheckCircle2 }> = {
    success: {
        bg: "rgba(16, 185, 129, 0.1)",
        border: "rgba(16, 185, 129, 0.3)",
        icon: CheckCircle2,
    },
    error: {
        bg: "rgba(239, 68, 68, 0.1)",
        border: "rgba(239, 68, 68, 0.3)",
        icon: XCircle,
    },
    warning: {
        bg: "rgba(245, 158, 11, 0.1)",
        border: "rgba(245, 158, 11, 0.3)",
        icon: AlertCircle,
    },
    info: {
        bg: "rgba(59, 130, 246, 0.1)",
        border: "rgba(59, 130, 246, 0.3)",
        icon: Info,
    },
};

const toastColors: Record<ToastType, string> = {
    success: "var(--color-success)",
    error: "var(--color-danger)",
    warning: "var(--color-warning)",
    info: "var(--color-primary)",
};

function ToastItem({ toast, onDismiss }: { toast: Toast; onDismiss: () => void }) {
    const style = toastStyles[toast.type];
    const Icon = style.icon;
    const color = toastColors[toast.type];

    return (
        <div
            className="flex items-start gap-3 p-4 rounded-xl border shadow-lg backdrop-blur-sm animate-slide-in-right"
            style={{
                backgroundColor: style.bg,
                borderColor: style.border,
                minWidth: "320px",
                maxWidth: "420px",
            }}
            role="alert"
            aria-live="polite"
        >
            <Icon className="w-5 h-5 shrink-0 mt-0.5" style={{ color }} />
            <div className="flex-1 min-w-0">
                <p
                    className="font-semibold text-sm"
                    style={{ color: "var(--color-foreground)" }}
                >
                    {toast.title}
                </p>
                {toast.message && (
                    <p
                        className="text-xs mt-1 opacity-80"
                        style={{ color: "var(--color-foreground-muted)" }}
                    >
                        {toast.message}
                    </p>
                )}
                {toast.requestId && (
                    <p
                        className="text-[10px] mt-2 font-mono opacity-60 uppercase tracking-wider"
                        style={{ color: "var(--color-foreground-muted)" }}
                    >
                        REQ: {toast.requestId}
                    </p>
                )}
            </div>
            <button
                onClick={onDismiss}
                className="p-1 rounded-lg hover:bg-[rgba(255,255,255,0.1)] transition-colors shrink-0"
                aria-label="Dismiss"
            >
                <X className="w-4 h-4" style={{ color: "var(--color-foreground-muted)" }} />
            </button>
        </div>
    );
}

function ToastContainer({
    toasts,
    onDismiss,
}: {
    toasts: Toast[];
    onDismiss: (id: string) => void;
}) {
    if (toasts.length === 0) return null;

    return (
        <div
            className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2"
            style={{ pointerEvents: "none" }}
        >
            {toasts.map((toast) => (
                <div key={toast.id} style={{ pointerEvents: "auto" }}>
                    <ToastItem toast={toast} onDismiss={() => onDismiss(toast.id)} />
                </div>
            ))}
        </div>
    );
}

// ==============================================================================
// CSS ANIMATION (add to globals.css)
// ==============================================================================
// @keyframes slide-in-right {
//   from { transform: translateX(100%); opacity: 0; }
//   to { transform: translateX(0); opacity: 1; }
// }
// .animate-slide-in-right { animation: slide-in-right 0.3s ease-out; }
