'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, Info, Trash2, X } from 'lucide-react';
import React, { createContext, useCallback, useContext, useState } from 'react';

// =============================================================================
// CONFIRMATION DIALOG TYPES
// =============================================================================

type ConfirmationType = 'danger' | 'warning' | 'info';

interface ConfirmationOptions {
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    type?: ConfirmationType;
    onConfirm: () => void | Promise<void>;
    onCancel?: () => void;
}

interface ConfirmationContextType {
    confirm: (options: ConfirmationOptions) => void;
    isOpen: boolean;
}

const ConfirmationContext = createContext<ConfirmationContextType | null>(null);

export function useConfirmation() {
    const context = useContext(ConfirmationContext);
    if (!context) {
        throw new Error('useConfirmation must be used within ConfirmationProvider');
    }
    return context;
}

// =============================================================================
// PROVIDER
// =============================================================================

export function ConfirmationProvider({ children }: { children: React.ReactNode }) {
    const [isOpen, setIsOpen] = useState(false);
    const [options, setOptions] = useState<ConfirmationOptions | null>(null);
    const [isLoading, setIsLoading] = useState(false);

    const confirm = useCallback((opts: ConfirmationOptions) => {
        setOptions(opts);
        setIsOpen(true);
    }, []);

    const handleConfirm = async () => {
        if (!options) return;

        setIsLoading(true);
        try {
            await options.onConfirm();
        } finally {
            setIsLoading(false);
            setIsOpen(false);
            setOptions(null);
        }
    };

    const handleCancel = () => {
        options?.onCancel?.();
        setIsOpen(false);
        setOptions(null);
    };

    const typeConfig = {
        danger: {
            icon: Trash2,
            iconBg: 'bg-red-500/20',
            iconColor: 'text-red-400',
            confirmBg: 'bg-red-600 hover:bg-red-500',
        },
        warning: {
            icon: AlertTriangle,
            iconBg: 'bg-amber-500/20',
            iconColor: 'text-amber-400',
            confirmBg: 'bg-amber-600 hover:bg-amber-500',
        },
        info: {
            icon: Info,
            iconBg: 'bg-blue-500/20',
            iconColor: 'text-blue-400',
            confirmBg: 'bg-blue-600 hover:bg-blue-500',
        },
    };

    const config = options ? typeConfig[options.type || 'danger'] : typeConfig.danger;
    const IconComponent = config.icon;

    const value = React.useMemo(() => ({ confirm, isOpen }), [confirm, isOpen]);

    return (
        <ConfirmationContext.Provider value={value}>
            {children}

            <AnimatePresence>
                {isOpen && options && (
                    <>
                        {/* Backdrop */}
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            data-testid="confirmation-backdrop"
                            className="fixed inset-0 z-50 bg-[rgba(0,0,0,0.6)] backdrop-blur-sm"
                            onClick={handleCancel}
                        />

                        {/* Dialog */}
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95, y: 20 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: 20 }}
                            role="dialog"
                            aria-modal="true"
                            className="fixed inset-0 z-50 flex items-center justify-center p-4"
                        >
                            <div className="w-full max-w-md bg-[#0a0a12] shadow-[0_0_50px_rgba(0,0,0,0.8)] border border-[rgba(255,255,255,0.1)] rounded-2xl overflow-hidden">
                                {/* Header */}
                                <div className="p-6 pb-4 flex items-start gap-4">
                                    <div className={`p-3 rounded-xl ${config.iconBg}`}>
                                        <IconComponent className={`w-6 h-6 ${config.iconColor}`} />
                                    </div>
                                    <div className="flex-1">
                                        <h3 className="text-lg font-semibold text-white">
                                            {options.title}
                                        </h3>
                                        <p className="text-sm text-gray-400 mt-1">
                                            {options.message}
                                        </p>
                                    </div>
                                    <button
                                        onClick={handleCancel}
                                        className="p-1.5 hover:bg-[rgba(255,255,255,0.1)] rounded-lg transition-colors"
                                    >
                                        <X className="w-5 h-5 text-gray-400" />
                                    </button>
                                </div>

                                {/* Actions */}
                                <div className="px-6 pb-6 flex gap-3 justify-end">
                                    <button
                                        onClick={handleCancel}
                                        disabled={isLoading}
                                        className="px-4 py-2.5 bg-[rgba(255,255,255,0.05)] hover:bg-[rgba(255,255,255,0.1)] border border-[rgba(255,255,255,0.1)] text-gray-300 font-medium rounded-xl transition-all disabled:cursor-not-allowed disabled:bg-[rgba(255,255,255,0.08)]"
                                    >
                                        {options.cancelLabel || 'Cancel'}
                                    </button>
                                    <button
                                        onClick={handleConfirm}
                                        disabled={isLoading}
                                        className={`px-4 py-2.5 ${config.confirmBg} text-white font-medium rounded-xl transition-all disabled:cursor-not-allowed disabled:brightness-90 flex items-center gap-2`}
                                    >
                                        {isLoading && (
                                            <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none">
                                                <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" style={{ opacity: 0.25 }} />
                                                <path fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" style={{ opacity: 0.75 }} />
                                            </svg>
                                        )}
                                        {options.confirmLabel || 'Confirm'}
                                    </button>
                                </div>
                            </div>
                        </motion.div>
                    </>
                )}
            </AnimatePresence>
        </ConfirmationContext.Provider>
    );
}

// =============================================================================
// HELPER HOOK FOR COMMON CONFIRMATIONS
// =============================================================================

export function useDeleteConfirmation() {
    const { confirm } = useConfirmation();

    return (itemName: string, onConfirm: () => void | Promise<void>) => {
        confirm({
            title: `Delete ${itemName}?`,
            message: `This action cannot be undone. ${itemName} will be permanently removed.`,
            confirmLabel: 'Delete',
            type: 'danger',
            onConfirm,
        });
    };
}
