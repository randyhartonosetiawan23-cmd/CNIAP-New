/**
 * @cniap/ui - Badge Component
 * Status badges with semantic variants
 */

'use client';

import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

// =============================================================================
// VARIANTS
// =============================================================================

const badgeVariants = cva(
    // Base
    [
        'inline-flex items-center justify-center gap-1',
        'font-medium rounded-full',
        'transition-colors duration-150',
    ].join(' '),
    {
        variants: {
            variant: {
                default: 'bg-primary/10 text-primary border border-primary/20',
                secondary: 'bg-surface-highlight text-foreground-muted border border-border',
                success: 'bg-success/10 text-success border border-success/20',
                warning: 'bg-warning/10 text-warning border border-warning/20',
                danger: 'bg-danger/10 text-danger border border-danger/20',
                info: 'bg-info/10 text-info border border-info/20',
                outline: 'bg-transparent border border-border text-foreground-muted',
            },
            size: {
                sm: 'px-2 py-0.5 text-[10px]',
                md: 'px-2.5 py-0.5 text-xs',
                lg: 'px-3 py-1 text-sm',
            },
        },
        defaultVariants: {
            variant: 'default',
            size: 'md',
        },
    }
);

// =============================================================================
// TYPES
// =============================================================================

export interface BadgeProps
    extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {
    /** Dot indicator before text */
    dot?: boolean;
    /** Dot color (overrides variant) */
    dotColor?: string;
    /** Icon before text */
    icon?: React.ReactNode;
    /** Removable badge */
    removable?: boolean;
    /** Called when remove button clicked */
    onRemove?: () => void;
}

// =============================================================================
// COMPONENT
// =============================================================================

export function Badge({
    className,
    variant,
    size,
    dot = false,
    dotColor,
    icon,
    removable = false,
    onRemove,
    children,
    ...props
}: BadgeProps) {
    // Dot color based on variant
    const getDotColor = () => {
        if (dotColor) return dotColor;

        const colors: Record<string, string> = {
            default: 'bg-primary',
            secondary: 'bg-foreground-muted',
            success: 'bg-success',
            warning: 'bg-warning',
            danger: 'bg-danger',
            info: 'bg-info',
            outline: 'bg-foreground-muted',
        };

        return colors[variant ?? 'default'];
    };

    return (
        <span
            className={cn(badgeVariants({ variant, size }), className)}
            {...props}
        >
            {/* Dot indicator */}
            {dot && (
                <span
                    className={cn(
                        'w-1.5 h-1.5 rounded-full',
                        getDotColor()
                    )}
                    aria-hidden="true"
                />
            )}

            {/* Icon */}
            {icon && (
                <span className="shrink-0" aria-hidden="true">
                    {icon}
                </span>
            )}

            {/* Content */}
            {children}

            {/* Remove button */}
            {removable && onRemove && (
                <button
                    onClick={(e) => {
                        e.stopPropagation();
                        onRemove();
                    }}
                    className={cn(
                        'ml-1 -mr-1 p-0.5 rounded-full',
                        'hover:bg-black/10 transition-colors',
                        'focus:outline-none focus:ring-1 focus:ring-current'
                    )}
                    aria-label="Remove"
                >
                    <svg
                        width="10"
                        height="10"
                        viewBox="0 0 10 10"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                    >
                        <path d="M2.5 2.5L7.5 7.5M7.5 2.5L2.5 7.5" />
                    </svg>
                </button>
            )}
        </span>
    );
}

// =============================================================================
// STATUS BADGE (Semantic shortcuts)
// =============================================================================

export interface StatusBadgeProps {
    status: 'online' | 'offline' | 'warning' | 'error' | 'pending' | 'unknown';
    label?: string;
    size?: 'sm' | 'md' | 'lg';
    className?: string;
}

export function StatusBadge({ status, label, size = 'md', className }: StatusBadgeProps) {
    const config: Record<string, { variant: BadgeProps['variant']; text: string }> = {
        online: { variant: 'success', text: 'Online' },
        offline: { variant: 'secondary', text: 'Offline' },
        warning: { variant: 'warning', text: 'Warning' },
        error: { variant: 'danger', text: 'Error' },
        pending: { variant: 'info', text: 'Pending' },
        unknown: { variant: 'secondary', text: 'Unknown' },
    };

    const { variant, text } = config[status] ?? config.unknown;

    return (
        <Badge variant={variant} size={size} dot className={className}>
            {label ?? text}
        </Badge>
    );
}

export { badgeVariants };
