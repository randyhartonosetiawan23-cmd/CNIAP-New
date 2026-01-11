/**
 * @cniap/ui - Secure Modal Component
 * Enterprise-grade modal with permission guards
 * 
 * @security OWASP-A01:2021 Broken Access Control
 */

'use client';

import React from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { cn } from '@/lib/utils';
import { X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useAuth, type Permission } from '../hooks/useAuth';

// =============================================================================
// TYPES
// =============================================================================

export interface ModalProps {
    /** Modal open state */
    open: boolean;
    /** Called when modal requests to close */
    onOpenChange: (open: boolean) => void;
    /** Modal title */
    title: string;
    /** Optional description below title */
    description?: string;
    /** Modal size */
    size?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
    /** Destructive styling (for delete confirmations) */
    destructive?: boolean;
    /** Required permission to open this modal */
    requiredPermission?: Permission;
    /** Prevent closing on overlay click (for important actions) */
    preventClose?: boolean;
    /** Children content */
    children: React.ReactNode;
}

export interface ModalBodyProps {
    children: React.ReactNode;
    className?: string;
}

export interface ModalFooterProps {
    children: React.ReactNode;
    className?: string;
}

// =============================================================================
// SIZE MAP
// =============================================================================

const sizeClasses: Record<NonNullable<ModalProps['size']>, string> = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-xl',
    full: 'max-w-[90vw] max-h-[90vh]',
};

// =============================================================================
// ANIMATION (Governance Compliant)
// =============================================================================

const overlayVariants = {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { duration: 0.15 } },
    exit: { opacity: 0, transition: { duration: 0.1 } },
} as const;

const contentVariants = {
    hidden: { opacity: 0, scale: 0.95, y: 10 },
    visible: {
        opacity: 1,
        scale: 1,
        y: 0,
        transition: { duration: 0.15, ease: 'easeOut' }
    },
    exit: {
        opacity: 0,
        scale: 0.95,
        y: 10,
        transition: { duration: 0.1 }
    },
} as const;

// =============================================================================
// COMPONENT
// =============================================================================

export function Modal({
    open,
    onOpenChange,
    title,
    description,
    size = 'md',
    destructive = false,
    requiredPermission,
    preventClose = false,
    children,
}: ModalProps) {
    const { hasPermission } = useAuth();

    // Permission check (Zero Trust)
    const hasAccess = requiredPermission
        ? hasPermission(requiredPermission)
        : true;

    // Block opening if no permission
    const handleOpenChange = (newOpen: boolean) => {
        if (newOpen && !hasAccess) {
            console.warn('[Security] Modal access denied - missing permission:', requiredPermission);
            return;
        }
        onOpenChange(newOpen);
    };

    // Handle overlay click
    const handleOverlayClick = (e: React.MouseEvent) => {
        if (preventClose) {
            e.preventDefault();
        }
    };

    return (
        <Dialog.Root open={open && hasAccess} onOpenChange={handleOpenChange}>
            <AnimatePresence mode="wait">
                {open && hasAccess && (
                    <Dialog.Portal forceMount>
                        {/* Overlay */}
                        <Dialog.Overlay asChild>
                            <motion.div
                                variants={overlayVariants}
                                initial="hidden"
                                animate="visible"
                                exit="exit"
                                className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm"
                                onClick={handleOverlayClick}
                            />
                        </Dialog.Overlay>

                        {/* Content */}
                        <Dialog.Content asChild>
                            <motion.div
                                variants={contentVariants}
                                initial="hidden"
                                animate="visible"
                                exit="exit"
                                className={cn(
                                    // Positioning
                                    'fixed left-1/2 top-1/2 z-50',
                                    '-translate-x-1/2 -translate-y-1/2',

                                    // Size
                                    'w-full',
                                    sizeClasses[size],

                                    // Styling
                                    'bg-surface border border-border rounded-xl shadow-2xl',
                                    'overflow-hidden',

                                    // Focus trap styling
                                    'focus:outline-none'
                                )}
                            >
                                {/* Header */}
                                <div className={cn(
                                    'px-6 py-4 border-b border-border',
                                    destructive && 'bg-danger/5'
                                )}>
                                    <div className="flex items-start justify-between">
                                        <div>
                                            <Dialog.Title className={cn(
                                                'text-lg font-semibold',
                                                destructive ? 'text-danger' : 'text-foreground'
                                            )}>
                                                {title}
                                            </Dialog.Title>
                                            {description && (
                                                <Dialog.Description className="mt-1 text-sm text-foreground-muted">
                                                    {description}
                                                </Dialog.Description>
                                            )}
                                        </div>

                                        {!preventClose && (
                                            <Dialog.Close asChild>
                                                <button
                                                    className={cn(
                                                        'p-1 rounded-md transition-colors',
                                                        'text-foreground-muted hover:text-foreground',
                                                        'hover:bg-surface-highlight',
                                                        'focus:outline-none focus:ring-2 focus:ring-primary/30'
                                                    )}
                                                    aria-label="Close"
                                                >
                                                    <X className="h-5 w-5" />
                                                </button>
                                            </Dialog.Close>
                                        )}
                                    </div>
                                </div>

                                {/* Content */}
                                {children}
                            </motion.div>
                        </Dialog.Content>
                    </Dialog.Portal>
                )}
            </AnimatePresence>
        </Dialog.Root>
    );
}

// =============================================================================
// SUB COMPONENTS
// =============================================================================

export function ModalBody({ children, className }: ModalBodyProps) {
    return (
        <div className={cn('px-6 py-4', className)}>
            {children}
        </div>
    );
}

export function ModalFooter({ children, className }: ModalFooterProps) {
    return (
        <div className={cn(
            'px-6 py-4 border-t border-border',
            'flex items-center justify-end gap-3',
            'bg-surface-highlight/30',
            className
        )}>
            {children}
        </div>
    );
}

// Attach sub-components
Modal.Body = ModalBody;
Modal.Footer = ModalFooter;
