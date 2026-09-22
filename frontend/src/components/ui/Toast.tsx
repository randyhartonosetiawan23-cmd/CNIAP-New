// [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Normalize toast surfaces and motion with the flat NAS interaction baseline.
// REASON  : Transient feedback used glass panels, heavy elevation, and spring scale motion that obscured dense workflows.
// IMPACT  : Toast presentation and motion only; notification delivery, dismissal, and durations remain unchanged.
// REF     : UI-CONSISTENCY-AUDIT-2026-09-18

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Route icon imports through the application icon registry.
// REASON  : Centralize Tabler icon usage behind the application icon registry.
// IMPACT  : Frontend icon source boundary only; component behavior remains unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17

'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, CheckCircle, Info, X, XCircle } from '@/lib/icons';
import React, { createContext, useCallback, useContext, useState } from 'react';

// =============================================================================
// TYPES
// =============================================================================

type ToastType = 'success' | 'error' | 'warning' | 'info';

interface Toast {
 id: string;
 type: ToastType;
 title: string;
 message?: string;
 duration?: number;
}

interface ToastContextType {
 toasts: Toast[];
 addToast: (toast: Omit<Toast, 'id'>) => void;
 removeToast: (id: string) => void;
 success: (title: string, message?: string) => void;
 error: (title: string, message?: string) => void;
 warning: (title: string, message?: string) => void;
 info: (title: string, message?: string) => void;
}

// =============================================================================
// CONTEXT
// =============================================================================

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export function useToast() {
 const context = useContext(ToastContext);
 if (!context) {
 throw new Error('useToast must be used within a ToastProvider');
 }
 return context;
}

// =============================================================================
// PROVIDER
// =============================================================================

/**
 * Toast Provider.
 *
 * wraps application to provide toast notification context.
 */
export function ToastProvider({ children }: { children: React.ReactNode }) {
 const [toasts, setToasts] = useState<Toast[]>([]);

 const removeToast = useCallback((id: string) => {
 setToasts((prev) => prev.filter((toast) => toast.id !== id));
 }, []);

 const addToast = useCallback(
 (toast: Omit<Toast, 'id'>) => {
 const id = `toast-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
 const newToast: Toast = { ...toast, id };
 setToasts((prev) => [...prev, newToast]);

 // Auto-dismiss
 const duration = toast.duration ?? 5000;
 if (duration > 0) {
 setTimeout(() => removeToast(id), duration);
 }
 },
 [removeToast]
 );

 const success = useCallback(
 (title: string, message?: string) => addToast({ type: 'success', title, message }),
 [addToast]
 );

 const error = useCallback(
 (title: string, message?: string) => addToast({ type: 'error', title, message, duration: 8000 }),
 [addToast]
 );

 const warning = useCallback(
 (title: string, message?: string) => addToast({ type: 'warning', title, message }),
 [addToast]
 );

 const info = useCallback(
 (title: string, message?: string) => addToast({ type: 'info', title, message }),
 [addToast]
 );

 return (
 <ToastContext.Provider value={{ toasts, addToast, removeToast, success, error, warning, info }}>
 {children}
 <ToastContainer toasts={toasts} onDismiss={removeToast} />
 </ToastContext.Provider>
 );
}

// =============================================================================
// TOAST CONTAINER
// =============================================================================

interface ToastContainerProps {
 toasts: Toast[];
 onDismiss: (id: string) => void;
}

function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
 return (
 <div className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 max-w-sm w-full pointer-events-none">
 <AnimatePresence mode="popLayout">
 {toasts.map((toast) => (
 <ToastItem key={toast.id} toast={toast} onDismiss={onDismiss} />
 ))}
 </AnimatePresence>
 </div>
 );
}

// =============================================================================
// TOAST ITEM
// =============================================================================

interface ToastItemProps {
 toast: Toast;
 onDismiss: (id: string) => void;
}

const toastStyles: Record<ToastType, { bg: string; border: string; icon: React.ReactNode }> = {
 success: {
 bg: 'bg-surface-1',
 border: 'border-[rgba(16,185,129,0.3)]',
 icon: <CheckCircle className="w-5 h-5 text-emerald-400" />,
 },
 error: {
 bg: 'bg-surface-1',
 border: 'border-red-500/30',
 icon: <XCircle className="w-5 h-5 text-red-400" />,
 },
 warning: {
 bg: 'bg-surface-1',
 border: 'border-amber-500/30',
 icon: <AlertTriangle className="w-5 h-5 text-amber-400" />,
 },
 info: {
 bg: 'bg-surface-1',
 border: 'border-blue-500/30',
 icon: <Info className="w-5 h-5 text-blue-400" />,
 },
};

function ToastItem({ toast, onDismiss }: ToastItemProps) {
 const style = toastStyles[toast.type];

 return (
 <motion.div
 layout
 initial={{ opacity: 0, y: 8 }}
 animate={{ opacity: 1, y: 0 }}
 exit={{ opacity: 0, y: 8 }}
 transition={{ duration: 0.15, ease: 'easeOut' }}
 className={`pointer-events-auto p-3 rounded-none border ${style.bg} ${style.border}`}
 >
 <div className="flex items-start gap-3">
 <div className="shrink-0 mt-0.5">{style.icon}</div>
 <div className="flex-1 min-w-0">
 <p className="text-sm font-semibold text-foreground">{toast.title}</p>
 {toast.message && (
 <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{toast.message}</p>
 )}
 </div>
 <button
 onClick={() => onDismiss(toast.id)}
 className="shrink-0 p-1 rounded-none hover:bg-surface-highlight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
 >
 <X className="w-4 h-4 text-muted-foreground" />
 </button>
 </div>
 </motion.div>
 );
}
