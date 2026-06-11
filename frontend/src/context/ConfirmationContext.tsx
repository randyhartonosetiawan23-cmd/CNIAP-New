'use client';

import { 
    TrashCan, 
    WarningAlt, 
    Information, 
    Close,
    Renew 
} from '@carbon/icons-react';
import React, { createContext, useCallback, useContext, useState } from 'react';
import { cn } from '@/lib/utils';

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
            icon: TrashCan,
            iconBg: 'bg-red-500/10',
            iconColor: 'text-red-500',
            borderColor: 'border-red-500/20',
            confirmBtn: 'bg-red-600 hover:bg-red-700 text-white border-transparent',
        },
        warning: {
            icon: WarningAlt,
            iconBg: 'bg-amber-500/10',
            iconColor: 'text-amber-500',
            borderColor: 'border-amber-500/20',
            confirmBtn: 'bg-amber-600 hover:bg-amber-700 text-white border-transparent',
        },
        info: {
            icon: Information,
            iconBg: 'bg-blue-500/10',
            iconColor: 'text-blue-500',
            borderColor: 'border-blue-500/20',
            confirmBtn: 'bg-blue-600 hover:bg-blue-700 text-white border-transparent',
        },
    };

    const config = options ? typeConfig[options.type || 'danger'] : typeConfig.danger;
    const IconComponent = config.icon;

    const value = React.useMemo(() => ({ confirm, isOpen }), [confirm, isOpen]);

    return (
        <ConfirmationContext.Provider value={value}>
            {children}

            {isOpen && options && (
                <div className="fixed inset-0 z-[9999] flex items-center justify-center">
                    {/* Backdrop - Static */}
                    <div 
                        className="absolute inset-0 bg-zinc-950/80 backdrop-blur-sm"
                        onClick={handleCancel}
                    />

                    {/* Dialog - Industrial Geometry */}
                    <div data-testid="confirmation-dialog" className="relative w-full max-w-[440px] bg-[#0c0c0e] border border-zinc-800 shadow-2xl rounded-sm overflow-hidden">
                        {/* Header Section */}
                        <div className="p-6 pb-2 flex items-start gap-4">
                            <div className={cn("flex-shrink-0 flex items-center justify-center w-10 h-10 border rounded-sm", config.iconBg, config.borderColor)}>
                                <IconComponent size={20} className={config.iconColor} />
                            </div>
                            <div className="flex-1 pt-0.5">
                                <h3 className="text-[15px] font-bold text-white tracking-tight leading-none">
                                    {options.title}
                                </h3>
                                <p className="text-[12px] text-zinc-300 mt-3 leading-relaxed">
                                    {options.message}
                                </p>
                            </div>
                            <button
                                onClick={handleCancel}
                                className="p-1.5 hover:bg-zinc-800 text-zinc-400 hover:text-white transition-none"
                            >
                                <Close size={18} />
                            </button>
                        </div>

                        {/* Actions Section - Compact NOC Style */}
                        <div className="px-6 py-4 mt-4 flex gap-3 justify-end border-t border-zinc-800/50 bg-zinc-900/20">
                            <button
                                onClick={handleCancel}
                                disabled={isLoading}
                                className="h-8 px-5 text-[12px] font-bold text-zinc-200 hover:text-white border border-zinc-700 bg-zinc-800/50 hover:bg-zinc-700 transition-none disabled:opacity-50"
                            >
                                {options.cancelLabel || 'Cancel'}
                            </button>
                            <button
                                onClick={handleConfirm}
                                disabled={isLoading}
                                className={cn("h-8 px-5 text-[12px] font-bold border transition-none flex items-center gap-2 disabled:opacity-50", config.confirmBtn)}
                            >
                                {isLoading && (
                                    <Renew size={14} className="animate-spin" />
                                )}
                                {options.confirmLabel || 'Confirm'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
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
