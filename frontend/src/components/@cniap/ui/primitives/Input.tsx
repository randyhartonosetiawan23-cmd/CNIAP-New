/**
 * @cniap/ui - Secure Input Component
 * Enterprise-grade input with XSS protection
 * 
 * @security OWASP-A03:2021 Injection Prevention
 */

'use client';

import React, { useState, useCallback, useId, useMemo } from 'react';
import { cn } from '@/lib/utils';
import { Eye, EyeOff, AlertCircle, Check } from 'lucide-react';
import { validateInput, type ValidationResult, PATTERNS } from '../utils/security';

// =============================================================================
// TYPES
// =============================================================================

export interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
    /** Label text */
    label?: string;
    /** Helper text below input */
    hint?: string;
    /** Error message */
    error?: string;
    /** Success message */
    success?: string;
    /** Input validation options */
    validation?: {
        maxLength?: number;
        minLength?: number;
        pattern?: RegExp;
        required?: boolean;
        /** Named pattern from PATTERNS constant */
        namedPattern?: keyof typeof PATTERNS;
    };
    /** Called with sanitized value */
    onChange?: (value: string, validation: ValidationResult) => void;
    /** Called on blur with final validation */
    onValidate?: (result: ValidationResult) => void;
    /** Show character count */
    showCount?: boolean;
    /** Allow password visibility toggle */
    showPasswordToggle?: boolean;
}

// =============================================================================
// COMPONENT
// =============================================================================

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
    (
        {
            className,
            label,
            hint,
            error,
            success,
            validation,
            onChange,
            onValidate,
            onBlur,
            showCount = false,
            showPasswordToggle = false,
            type = 'text',
            id: providedId,
            ...props
        },
        ref
    ) => {
        const generatedId = useId();
        const id = providedId ?? generatedId;

        const [internalValue, setInternalValue] = useState(
            (props.defaultValue as string) ?? ''
        );
        const [showPassword, setShowPassword] = useState(false);
        const [touched, setTouched] = useState(false);

        // Determine effective type (for password toggle)
        const effectiveType = type === 'password' && showPassword ? 'text' : type;

        // Get pattern from validation config (memoized)
        const pattern = useMemo(() => {
            if (validation?.pattern) return validation.pattern;
            if (validation?.namedPattern) return PATTERNS[validation.namedPattern];
            return undefined;
        }, [validation?.pattern, validation?.namedPattern]);

        // Handle change with sanitization
        const handleChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
            const rawValue = e.target.value;
            setInternalValue(rawValue);

            if (onChange) {
                const result = validateInput(rawValue, {
                    maxLength: validation?.maxLength,
                    minLength: validation?.minLength,
                    pattern,
                    required: validation?.required,
                    trim: false,
                    allowHtml: false,
                });

                onChange(rawValue, result);
            }
        }, [onChange, validation?.maxLength, validation?.minLength, validation?.required, pattern]);

        // Handle blur with final validation
        const handleBlur = useCallback((e: React.FocusEvent<HTMLInputElement>) => {
            setTouched(true);

            const result = validateInput(e.target.value, {
                maxLength: validation?.maxLength,
                minLength: validation?.minLength,
                pattern,
                required: validation?.required,
                trim: true,
                allowHtml: false,
            });

            onValidate?.(result);
            onBlur?.(e);
        }, [onValidate, onBlur, validation?.maxLength, validation?.minLength, validation?.required, pattern]);

        // Determine visual state
        const hasError = Boolean(error) || (touched && validation?.required && !internalValue);
        const hasSuccess = Boolean(success) && !hasError;

        return (
            <div className="space-y-1.5">
                {/* Label */}
                {label && (
                    <label
                        htmlFor={id}
                        className="block text-sm font-medium text-foreground"
                    >
                        {label}
                        {validation?.required && (
                            <span className="text-danger ml-1" aria-hidden="true">*</span>
                        )}
                    </label>
                )}

                {/* Input wrapper */}
                <div className="relative">
                    <input
                        ref={ref}
                        id={id}
                        type={effectiveType}
                        value={props.value ?? internalValue}
                        onChange={handleChange}
                        onBlur={handleBlur}
                        maxLength={validation?.maxLength}
                        aria-invalid={hasError}
                        aria-describedby={
                            error ? `${id}-error` :
                                hint ? `${id}-hint` :
                                    undefined
                        }
                        className={cn(
                            // Base styles
                            'w-full px-3 py-2 rounded-lg text-sm',
                            'bg-surface border transition-all duration-150',
                            'placeholder:text-foreground-muted/50',
                            'focus:outline-none focus:ring-2 focus:ring-offset-1',

                            // State styles
                            hasError && 'border-danger focus:ring-danger/30',
                            hasSuccess && 'border-success focus:ring-success/30',
                            !hasError && !hasSuccess && 'border-border focus:ring-primary/30 focus:border-primary',

                            // Disabled
                            'disabled:opacity-50 disabled:cursor-not-allowed',

                            // Password toggle padding
                            type === 'password' && showPasswordToggle && 'pr-10',

                            className
                        )}
                        {...props}
                    />

                    {/* Password toggle */}
                    {type === 'password' && showPasswordToggle && (
                        <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-foreground-muted hover:text-foreground transition-colors"
                            tabIndex={-1}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                        >
                            {showPassword ? (
                                <EyeOff className="h-4 w-4" />
                            ) : (
                                <Eye className="h-4 w-4" />
                            )}
                        </button>
                    )}

                    {/* Status icon */}
                    {hasError && type !== 'password' && (
                        <AlertCircle
                            className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-danger"
                            aria-hidden="true"
                        />
                    )}
                    {hasSuccess && type !== 'password' && (
                        <Check
                            className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-success"
                            aria-hidden="true"
                        />
                    )}
                </div>

                {/* Helper text / Error / Success */}
                <div className="flex justify-between text-xs">
                    <div>
                        {error && (
                            <p id={`${id}-error`} className="text-danger" role="alert">
                                {error}
                            </p>
                        )}
                        {success && !error && (
                            <p className="text-success">{success}</p>
                        )}
                        {hint && !error && !success && (
                            <p id={`${id}-hint`} className="text-foreground-muted">
                                {hint}
                            </p>
                        )}
                    </div>

                    {/* Character count */}
                    {showCount && validation?.maxLength && (
                        <span
                            className={cn(
                                'text-foreground-muted',
                                internalValue.length > validation.maxLength * 0.9 && 'text-warning',
                                internalValue.length >= validation.maxLength && 'text-danger'
                            )}
                        >
                            {internalValue.length}/{validation.maxLength}
                        </span>
                    )}
                </div>
            </div>
        );
    }
);

Input.displayName = 'Input';
