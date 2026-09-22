// [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Normalize the rendered global toast surface to the enterprise shell baseline.
// REASON  : GlobalProviders renders this provider, while the legacy Toast component is not the runtime notification path.
// IMPACT  : Toast presentation, responsive sizing, and dismiss-button accessibility only; delivery and timing remain unchanged.
// REF     : UI-GLOBAL-TOAST-CONSISTENCY-2026-09-18

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Route icon imports through the application icon registry.
// REASON  : Centralize Tabler icon usage behind the application icon registry.
// IMPACT  : Frontend icon source boundary only; component behavior remains unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17

"use client";

import { AlertCircle, CheckCircle2, Info, X, XCircle } from "@/lib/icons";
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

const toastStyles: Record<ToastType, { borderClass: string; icon: typeof CheckCircle2; iconClass: string }> = {
  success: {
  borderClass: "border-success/30",
  icon: CheckCircle2,
  iconClass: "text-success",
  },
  error: {
  borderClass: "border-danger/30",
  icon: XCircle,
  iconClass: "text-danger",
  },
  warning: {
  borderClass: "border-warning/30",
  icon: AlertCircle,
  iconClass: "text-warning",
  },
  info: {
  borderClass: "border-primary/30",
  icon: Info,
  iconClass: "text-primary",
  },
};

function ToastItem({ toast, onDismiss }: { toast: Toast; onDismiss: () => void }) {
  const style = toastStyles[toast.type];
  const Icon = style.icon;

  return (
  <div
  className={`flex w-[calc(100vw-2rem)] max-w-[420px] items-start gap-3 rounded-none border ${style.borderClass} bg-surface-1 p-3 shadow-none animate-in fade-in slide-in-from-right-2 duration-150`}
  role="alert"
  aria-live="polite"
  >
  <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${style.iconClass}`} />
  <div className="flex-1 min-w-0">
  <p className="text-sm font-semibold text-foreground">
  {toast.title}
  </p>
  {toast.message && (
  <p className="mt-1 text-xs text-muted-foreground">
  {toast.message}
  </p>
  )}
  {toast.requestId && (
  <p className="mt-2 font-mono text-[10px] tracking-wider text-muted-foreground">
  REQ: {toast.requestId}
  </p>
  )}
  </div>
  <button
  type="button"
  onClick={onDismiss}
  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-none text-muted-foreground transition-colors hover:bg-surface-highlight hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
  aria-label="Dismiss"
  >
  <X className="h-4 w-4" />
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
  className="fixed bottom-4 right-4 z-[100] flex max-w-[calc(100vw-2rem)] flex-col gap-2"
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
