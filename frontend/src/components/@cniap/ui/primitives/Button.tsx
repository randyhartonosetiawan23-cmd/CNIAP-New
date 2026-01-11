/**
 * @cniap/ui - Secure Button Component
 * Enterprise-grade button with permission guards
 * 
 * @security OWASP-A01:2021 Broken Access Control
 */

'use client';

import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';
import { Loader2 } from 'lucide-react';
import { useAuth, type Permission } from '../hooks/useAuth';

// =============================================================================
// VARIANTS (Following Governance Standards)
// =============================================================================

const buttonVariants = cva(
    // Base styles
    [
        'inline-flex items-center justify-center gap-2',
        'font-medium rounded-lg transition-all duration-150',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2',
        'disabled:pointer-events-none disabled:opacity-50',
        'select-none',
    ].join(' '),
    {
        variants: {
            variant: {
                primary: [
                    'bg-primary text-primary-foreground',
                    'hover:bg-primary/90',
                    'focus-visible:ring-primary',
                    'shadow-sm hover:shadow-md',
                ].join(' '),
                secondary: [
                    'bg-secondary text-secondary-foreground',
                    'hover:bg-secondary/80',
                    'focus-visible:ring-secondary',
                ].join(' '),
                outline: [
                    'border border-border bg-transparent',
                    'hover:bg-surface-highlight hover:border-primary/50',
                    'focus-visible:ring-primary',
                ].join(' '),
                ghost: [
                    'bg-transparent',
                    'hover:bg-surface-highlight',
                    'focus-visible:ring-primary',
                ].join(' '),
                destructive: [
                    'bg-danger text-danger-foreground',
                    'hover:bg-danger/90',
                    'focus-visible:ring-danger',
                    'shadow-sm',
                ].join(' '),
                link: [
                    'text-primary underline-offset-4',
                    'hover:underline',
                    'focus-visible:ring-primary',
                ].join(' '),
            },
            size: {
                sm: 'h-7 px-3 text-xs',
                md: 'h-9 px-4 text-sm',
                lg: 'h-11 px-6 text-base',
                icon: 'h-9 w-9 p-0',
            },
        },
        defaultVariants: {
            variant: 'primary',
            size: 'md',
        },
    }
);

// =============================================================================
// TYPES
// =============================================================================

export interface ButtonProps
    extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
    /** Show loading spinner */
    loading?: boolean;
    /** Required permission to render/enable this button */
    requiredPermission?: Permission;
    /** If true, hides button when permission denied. If false, shows disabled. */
    hideOnDenied?: boolean;
    /** Confirm action before executing (for destructive actions) */
    confirmMessage?: string;
    /** Audit log action name (for destructive operations) */
    auditAction?: string;
}

// =============================================================================
// COMPONENT
// =============================================================================

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
    (
        {
            className,
            variant,
            size,
            loading = false,
            disabled,
            requiredPermission,
            hideOnDenied = false,
            confirmMessage,
            auditAction,
            onClick,
            children,
            ...props
        },
        ref
    ) => {
        const { hasPermission, user } = useAuth();

        // Permission check (Zero Trust)
        const hasAccess = requiredPermission
            ? hasPermission(requiredPermission)
            : true;

        // Hide if no permission and hideOnDenied is true
        if (!hasAccess && hideOnDenied) {
            return null;
        }

        // Handle click with optional confirmation
        const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
            if (loading || disabled || !hasAccess) {
                e.preventDefault();
                return;
            }

            // Confirmation dialog for destructive actions
            if (confirmMessage) {
                const confirmed = window.confirm(confirmMessage);
                if (!confirmed) {
                    e.preventDefault();
                    return;
                }
            }

            // Audit log for sensitive actions
            if (auditAction && process.env.NODE_ENV === 'development') {
                console.info(`[Audit] ${auditAction} by ${user?.username ?? 'unknown'}`);
            }

            onClick?.(e);
        };

        return (
            <button
                ref={ref}
                className={cn(buttonVariants({ variant, size }), className)}
                disabled={disabled || loading || !hasAccess}
                onClick={handleClick}
                aria-busy={loading}
                {...props}
            >
                {loading && (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                )}
                {children}
            </button>
        );
    }
);

Button.displayName = 'Button';

export { buttonVariants };
