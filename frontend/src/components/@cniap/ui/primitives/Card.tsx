/**
 * @cniap/ui - Card Component
 * Enterprise card with glassmorphism variants
 */

'use client';

import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

// =============================================================================
// VARIANTS
// =============================================================================

const cardVariants = cva(
    // Base
    'relative overflow-hidden rounded-xl border transition-all duration-200',
    {
        variants: {
            variant: {
                default: [
                    'bg-surface border-border',
                    'shadow-sm',
                ].join(' '),
                glass: [
                    'bg-surface/70 backdrop-blur-xl border-border/50',
                    'shadow-lg shadow-black/5',
                ].join(' '),
                elevated: [
                    'bg-surface border-border',
                    'shadow-xl shadow-black/10',
                ].join(' '),
                outline: [
                    'bg-transparent border-border',
                ].join(' '),
                ghost: [
                    'bg-transparent border-transparent',
                ].join(' '),
            },
            padding: {
                none: '',
                sm: 'p-3',
                md: 'p-4',
                lg: 'p-6',
            },
            interactive: {
                true: [
                    'cursor-pointer',
                    'hover:-translate-y-0.5 hover:shadow-lg',
                    'hover:border-primary/30',
                    'active:translate-y-0 active:shadow-md',
                ].join(' '),
                false: '',
            },
        },
        defaultVariants: {
            variant: 'default',
            padding: 'md',
            interactive: false,
        },
    }
);

// =============================================================================
// TYPES
// =============================================================================

export interface CardProps
    extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof cardVariants> {
    /** Card element type */
    as?: 'div' | 'article' | 'section';
}

export interface CardHeaderProps extends React.HTMLAttributes<HTMLDivElement> {
    /** Header title */
    title?: string;
    /** Header description */
    description?: string;
    /** Actions on the right side */
    actions?: React.ReactNode;
}

export type CardContentProps = React.HTMLAttributes<HTMLDivElement>;

export type CardFooterProps = React.HTMLAttributes<HTMLDivElement>;

// =============================================================================
// CARD ROOT
// =============================================================================

export const Card = React.forwardRef<HTMLDivElement, CardProps>(
    ({ className, variant, padding, interactive, as = 'div', ...props }, ref) => {
        const Component = as;

        return (
            <Component
                ref={ref}
                className={cn(cardVariants({ variant, padding, interactive }), className)}
                {...props}
            />
        );
    }
);

Card.displayName = 'Card';

// =============================================================================
// CARD HEADER
// =============================================================================

export const CardHeader = React.forwardRef<HTMLDivElement, CardHeaderProps>(
    ({ className, title, description, actions, children, ...props }, ref) => {
        return (
            <div
                ref={ref}
                className={cn(
                    'flex items-start justify-between gap-4',
                    'pb-4 border-b border-border/50',
                    className
                )}
                {...props}
            >
                {title || description ? (
                    <div className="space-y-1">
                        {title && (
                            <h3 className="text-lg font-semibold text-foreground">
                                {title}
                            </h3>
                        )}
                        {description && (
                            <p className="text-sm text-foreground-muted">
                                {description}
                            </p>
                        )}
                    </div>
                ) : (
                    <div>{children}</div>
                )}

                {actions && (
                    <div className="flex items-center gap-2 shrink-0">
                        {actions}
                    </div>
                )}
            </div>
        );
    }
);

CardHeader.displayName = 'CardHeader';

// =============================================================================
// CARD CONTENT
// =============================================================================

export const CardContent = React.forwardRef<HTMLDivElement, CardContentProps>(
    ({ className, ...props }, ref) => {
        return (
            <div
                ref={ref}
                className={cn('py-4', className)}
                {...props}
            />
        );
    }
);

CardContent.displayName = 'CardContent';

// =============================================================================
// CARD FOOTER
// =============================================================================

export const CardFooter = React.forwardRef<HTMLDivElement, CardFooterProps>(
    ({ className, ...props }, ref) => {
        return (
            <div
                ref={ref}
                className={cn(
                    'flex items-center justify-end gap-3',
                    'pt-4 border-t border-border/50',
                    className
                )}
                {...props}
            />
        );
    }
);

CardFooter.displayName = 'CardFooter';

export { cardVariants };
