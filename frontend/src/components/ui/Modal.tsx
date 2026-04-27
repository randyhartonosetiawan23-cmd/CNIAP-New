/**
 * @deprecated Use @cniap/ui Modal instead
 * This file is a compatibility wrapper for existing imports.
 * 
 * Migration: Replace `import { Modal } from '@/components/ui/Modal'`
 * With: `import { Modal } from '@/components/@cniap/ui'`
 */

'use client';

import React, { useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

// Legacy interface (backward compatible)
interface LegacyModalProps {
    isOpen: boolean;
    onClose: () => void;
    title: React.ReactNode;
    subtitle?: string; // Standardized
    children: React.ReactNode;
    size?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
    showCloseButton?: boolean;
    className?: string;
}

// New @cniap/ui interface (forward compatible)
interface CniapModalProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    title: React.ReactNode;
    subtitle?: string; // Standardized
    children: React.ReactNode;
    size?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
    description?: string; // Legacy
    destructive?: boolean;
}

type ModalProps = LegacyModalProps | CniapModalProps;

const SIZE_CLASSES = {
    sm: 'max-w-sm',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
    full: 'max-w-[90vw]',
};

function isLegacyProps(props: ModalProps): props is LegacyModalProps {
    return 'isOpen' in props;
}

export function Modal(props: ModalProps) {
    // Normalize props for both APIs
    const isOpen = isLegacyProps(props) ? props.isOpen : props.open;
    const showCloseButton = isLegacyProps(props) ? props.showCloseButton ?? true : true;
    const { title, children, size = 'md' } = props;
    const className = isLegacyProps(props) ? props.className : undefined;
    const destructive = !isLegacyProps(props) && props.destructive;
    const subtitle = props.subtitle || (!isLegacyProps(props) ? props.description : undefined);

    // Memoize onClose to prevent dependency changes
    const onOpenChange = isLegacyProps(props) ? undefined : props.onOpenChange;
    const legacyOnClose = isLegacyProps(props) ? props.onClose : undefined;

    const onClose = useMemo(() => {
        return legacyOnClose ?? (() => onOpenChange?.(false));
    }, [legacyOnClose, onOpenChange]);

    // Handle Escape key
    const handleKeyDown = useCallback((e: KeyboardEvent) => {
        if (e.key === 'Escape') onClose();
    }, [onClose]);

    useEffect(() => {
        if (isOpen) {
            document.addEventListener('keydown', handleKeyDown);
            document.body.style.overflow = 'hidden';
        }
        return () => {
            document.removeEventListener('keydown', handleKeyDown);
            document.body.style.overflow = '';
        };
    }, [isOpen, handleKeyDown]);

    return (
        <AnimatePresence>
            {isOpen && (
                <>
                    {/* Backdrop */}
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        className="fixed inset-0 z-50 bg-[rgba(0,0,0,0.8)] backdrop-blur-sm"
                        onClick={onClose}
                    />

                    {/* Modal */}
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95, y: 20 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: 20 }}
                            transition={{
                                type: 'spring',
                                stiffness: 400,
                                damping: 30
                            }}
                            className={cn(
                                'relative w-full max-h-[90vh] overflow-hidden pointer-events-auto',
                                'bg-surface border border-border',
                                'rounded-2xl shadow-2xl backdrop-blur-xl',
                                SIZE_CLASSES[size],
                                className
                            )}
                        >
                            {/* Header */}
                            <div className={cn(
                                'flex justify-between items-center p-6 border-b border-border sticky top-0 bg-surface/95 backdrop-blur z-10',
                                destructive && 'bg-danger/5'
                            )}>
                                <div>
                                    <h2 className={cn(
                                        'text-xl font-bold tracking-tight',
                                        destructive ? 'text-danger' : 'text-foreground'
                                    )}>
                                        {title}
                                    </h2>
                                    {subtitle && (
                                        <p className="mt-1 text-sm text-foreground-muted">
                                            {subtitle}
                                        </p>
                                    )}
                                </div>
                                {showCloseButton && (
                                    <motion.button
                                        onClick={onClose}
                                        className={cn(
                                            'text-foreground-muted hover:text-foreground',
                                            'transition-colors p-2 rounded-xl',
                                            'bg-surface-highlight hover:bg-surface-highlight/80',
                                            'border border-transparent hover:border-border'
                                        )}
                                        whileHover={{ scale: 1.05 }}
                                        whileTap={{ scale: 0.95 }}
                                    >
                                        <X className="w-5 h-5" />
                                    </motion.button>
                                )}
                            </div>

                            {/* Content */}
                            <div className="p-6 overflow-y-auto max-h-[calc(90vh-80px)]">
                                {children}
                            </div>
                        </motion.div>
                    </div>
                </>
            )}
        </AnimatePresence>
    );
}

// Sub-components for @cniap/ui API compatibility
export function ModalBody({ children, className }: { children: React.ReactNode; className?: string }) {
    return <div className={cn('py-2', className)}>{children}</div>;
}

export function ModalFooter({ children, className }: { children: React.ReactNode; className?: string }) {
    return (
        <div className={cn('flex items-center justify-end gap-3 pt-4 border-t border-border mt-4', className)}>
            {children}
        </div>
    );
}

Modal.Body = ModalBody;
Modal.Footer = ModalFooter;

export default Modal;
