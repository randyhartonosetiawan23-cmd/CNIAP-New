// [2026-05-07] Antigravity
// CHANGE  : Created IndustrialDrawer component for context-aware detail panels
// REASON  : Replace blocking modals with professional side drawers for better operational flow
// IMPACT  : Global administrative interface (NAS, Policy, User Details)
// REF     : NOC-PREMIUM-UI

import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { IconX } from '@tabler/icons-react';
import { cn } from '@/lib/utils';

interface IndustrialDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    title: string;
    subtitle?: string;
    children: React.ReactNode;
    footer?: React.ReactNode;
    width?: string; // e.g., 'w-[400px]' or 'max-w-md'
}

export function IndustrialDrawer({
    isOpen,
    onClose,
    title,
    subtitle,
    children,
    footer,
    width = 'max-w-xl'
}: IndustrialDrawerProps) {
    // Handle Escape key
    useEffect(() => {
        const handleEsc = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        if (isOpen) window.addEventListener('keydown', handleEsc);
        return () => window.removeEventListener('keydown', handleEsc);
    }, [isOpen, onClose]);

    return (
        <AnimatePresence>
            {isOpen && (
                <>
                    {/* Backdrop */}
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={onClose}
                        className="fixed inset-0 bg-black/60 backdrop-blur-[2px] z-[100]"
                    />

                    {/* Drawer Panel */}
                    <motion.div
                        initial={{ x: '100%' }}
                        animate={{ x: 0 }}
                        exit={{ x: '100%' }}
                        transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                        className={cn(
                            "fixed top-0 right-0 h-full bg-zinc-950 border-l border-zinc-800 shadow-2xl z-[101] flex flex-col",
                            width
                        )}
                    >
                        {/* Drawer Header */}
                        <div className="px-8 py-7 border-b border-zinc-800 bg-zinc-900/50 flex items-center justify-between">
                            <div className="flex flex-col gap-1">
                                <h3 className="text-lg font-bold tracking-tight text-zinc-100">
                                    {title}
                                </h3>
                                {subtitle && (
                                    <p className="text-[11px] font-medium text-zinc-500 tracking-tight">
                                        {subtitle}
                                    </p>
                                )}
                            </div>
                            <button
                                onClick={onClose}
                                className="p-2 hover:bg-zinc-800 text-zinc-500 hover:text-zinc-100 transition-colors"
                            >
                                <IconX className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Drawer Content */}
                        <div className="flex-1 overflow-y-auto custom-scrollbar p-8">
                            {children}
                        </div>

                        {/* Drawer Footer */}
                        {footer && (
                            <div className="px-8 py-6 border-t border-zinc-800 bg-zinc-900/30">
                                {footer}
                            </div>
                        )}
                    </motion.div>
                </>
            )}
        </AnimatePresence>
    );
}
