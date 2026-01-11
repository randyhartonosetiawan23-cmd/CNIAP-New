/**
 * @cniap/ui - FormField Pattern
 * Accessible form field wrapper with validation
 */

'use client';

import React, { useId } from 'react';
import { cn } from '@/lib/utils';
import { AlertCircle, Info } from 'lucide-react';
import { Tooltip } from '../primitives/Tooltip';

// =============================================================================
// TYPES
// =============================================================================

export interface FormFieldProps {
    /** Field label */
    label: string;
    /** Field name (for form submission) */
    name: string;
    /** Required field indicator */
    required?: boolean;
    /** Error message */
    error?: string;
    /** Success message */
    success?: string;
    /** Helper text */
    hint?: string;
    /** Info tooltip */
    info?: string;
    /** Disabled state */
    disabled?: boolean;
    /** Children input element */
    children: React.ReactElement<{ id?: string; name?: string; disabled?: boolean; 'aria-invalid'?: boolean; 'aria-describedby'?: string }>;
    /** Custom className */
    className?: string;
}

// =============================================================================
// COMPONENT
// =============================================================================

export function FormField({
    label,
    name,
    required = false,
    error,
    success,
    hint,
    info,
    disabled = false,
    children,
    className,
}: FormFieldProps) {
    const generatedId = useId();
    const id = `field-${name}-${generatedId}`;
    const errorId = `${id}-error`;
    const hintId = `${id}-hint`;

    // Clone child with necessary props
    const childWithProps = React.cloneElement(children, {
        id,
        name,
        disabled,
        'aria-invalid': Boolean(error),
        'aria-describedby': error ? errorId : hint ? hintId : undefined,
    });

    return (
        <div className={cn('space-y-1.5', disabled && 'opacity-60', className)}>
            {/* Label row */}
            <div className="flex items-center justify-between">
                <label
                    htmlFor={id}
                    className="block text-sm font-medium text-foreground"
                >
                    {label}
                    {required && (
                        <span className="text-danger ml-1" aria-hidden="true">*</span>
                    )}
                </label>

                {/* Info tooltip */}
                {info && (
                    <Tooltip content={info}>
                        <button
                            type="button"
                            className="p-0.5 text-foreground-muted hover:text-foreground transition-colors"
                            tabIndex={-1}
                        >
                            <Info className="h-3.5 w-3.5" />
                        </button>
                    </Tooltip>
                )}
            </div>

            {/* Input */}
            {childWithProps}

            {/* Messages */}
            {(error || success || hint) && (
                <div className="flex items-start gap-1.5">
                    {error && (
                        <>
                            <AlertCircle className="h-3.5 w-3.5 text-danger shrink-0 mt-0.5" aria-hidden="true" />
                            <p id={errorId} className="text-xs text-danger" role="alert">
                                {error}
                            </p>
                        </>
                    )}

                    {success && !error && (
                        <p className="text-xs text-success">{success}</p>
                    )}

                    {hint && !error && !success && (
                        <p id={hintId} className="text-xs text-foreground-muted">
                            {hint}
                        </p>
                    )}
                </div>
            )}
        </div>
    );
}

// =============================================================================
// FORM SECTION (For grouping fields)
// =============================================================================

export interface FormSectionProps {
    /** Section title */
    title: string;
    /** Section description */
    description?: string;
    /** Children form fields */
    children: React.ReactNode;
    /** Custom className */
    className?: string;
}

export function FormSection({
    title,
    description,
    children,
    className,
}: FormSectionProps) {
    return (
        <fieldset className={cn('space-y-4', className)}>
            <legend className="sr-only">{title}</legend>

            <div className="pb-4 border-b border-border">
                <h3 className="text-lg font-semibold text-foreground">{title}</h3>
                {description && (
                    <p className="mt-1 text-sm text-foreground-muted">{description}</p>
                )}
            </div>

            <div className="space-y-4">
                {children}
            </div>
        </fieldset>
    );
}

// =============================================================================
// FORM ACTIONS (For submit/cancel buttons)
// =============================================================================

export interface FormActionsProps {
    children: React.ReactNode;
    /** Align buttons */
    align?: 'left' | 'center' | 'right' | 'between';
    /** Custom className */
    className?: string;
}

export function FormActions({
    children,
    align = 'right',
    className,
}: FormActionsProps) {
    const alignClasses = {
        left: 'justify-start',
        center: 'justify-center',
        right: 'justify-end',
        between: 'justify-between',
    };

    return (
        <div className={cn(
            'flex items-center gap-3 pt-6 border-t border-border',
            alignClasses[align],
            className
        )}>
            {children}
        </div>
    );
}
