/**
 * @cniap/ui - Progress Component
 * Accessible progress bar with semantic variants
 */

'use client';

import React from 'react';
import * as ProgressPrimitive from '@radix-ui/react-progress';
import { cn } from '@/lib/utils';

// =============================================================================
// TYPES
// =============================================================================

export interface ProgressProps {
    /** Current value (0-100) */
    value: number;
    /** Maximum value */
    max?: number;
    /** Visual variant */
    variant?: 'default' | 'success' | 'warning' | 'danger' | 'info';
    /** Size */
    size?: 'sm' | 'md' | 'lg';
    /** Show percentage label */
    showLabel?: boolean;
    /** Custom label format */
    labelFormat?: (value: number, max: number) => string;
    /** Indeterminate (loading) state */
    indeterminate?: boolean;
    /** Accessible label */
    'aria-label'?: string;
    /** Custom className */
    className?: string;
}

// =============================================================================
// COMPONENT
// =============================================================================

export function Progress({
    value,
    max = 100,
    variant = 'default',
    size = 'md',
    showLabel = false,
    labelFormat,
    indeterminate = false,
    'aria-label': ariaLabel,
    className,
}: ProgressProps) {
    // Clamp value
    const clampedValue = Math.min(Math.max(0, value), max);
    const percentage = (clampedValue / max) * 100;

    // Size classes
    const sizeClasses = {
        sm: 'h-1',
        md: 'h-2',
        lg: 'h-3',
    };

    // Variant colors
    const variantClasses = {
        default: 'bg-primary',
        success: 'bg-success',
        warning: 'bg-warning',
        danger: 'bg-danger',
        info: 'bg-info',
    };

    // Default label format
    const defaultLabelFormat = (v: number, m: number) => `${Math.round((v / m) * 100)}%`;
    const formatLabel = labelFormat ?? defaultLabelFormat;

    return (
        <div className={cn('w-full', className)}>
            <ProgressPrimitive.Root
                value={indeterminate ? undefined : clampedValue}
                max={max}
                aria-label={ariaLabel}
                className={cn(
                    'relative overflow-hidden rounded-full',
                    'bg-surface-highlight',
                    sizeClasses[size]
                )}
            >
                <ProgressPrimitive.Indicator
                    className={cn(
                        'h-full rounded-full transition-transform duration-300 ease-out',
                        variantClasses[variant],
                        indeterminate && 'animate-pulse'
                    )}
                    style={{
                        transform: indeterminate
                            ? 'translateX(-50%)'
                            : `translateX(-${100 - percentage}%)`
                    }}
                />
            </ProgressPrimitive.Root>

            {showLabel && !indeterminate && (
                <div className="flex justify-between mt-1 text-xs text-foreground-muted">
                    <span>{formatLabel(clampedValue, max)}</span>
                    {labelFormat && <span>{clampedValue} / {max}</span>}
                </div>
            )}
        </div>
    );
}

// =============================================================================
// CIRCULAR PROGRESS (For KPI widgets)
// =============================================================================

export interface CircularProgressProps {
    /** Current value (0-100) */
    value: number;
    /** Size in pixels */
    size?: number;
    /** Stroke width */
    strokeWidth?: number;
    /** Visual variant */
    variant?: 'default' | 'success' | 'warning' | 'danger';
    /** Show percentage in center */
    showValue?: boolean;
    /** Custom content in center */
    children?: React.ReactNode;
    /** Custom className */
    className?: string;
}

export function CircularProgress({
    value,
    size = 80,
    strokeWidth = 8,
    variant = 'default',
    showValue = true,
    children,
    className,
}: CircularProgressProps) {
    const clampedValue = Math.min(Math.max(0, value), 100);

    const radius = (size - strokeWidth) / 2;
    const circumference = radius * 2 * Math.PI;
    const offset = circumference - (clampedValue / 100) * circumference;

    const variantColors = {
        default: 'stroke-primary',
        success: 'stroke-success',
        warning: 'stroke-warning',
        danger: 'stroke-danger',
    };

    return (
        <div
            className={cn('relative inline-flex items-center justify-center', className)}
            style={{ width: size, height: size }}
        >
            <svg
                width={size}
                height={size}
                viewBox={`0 0 ${size} ${size}`}
                className="transform -rotate-90"
            >
                {/* Background circle */}
                <circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    strokeWidth={strokeWidth}
                    className="stroke-surface-highlight"
                />

                {/* Progress circle */}
                <circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    strokeWidth={strokeWidth}
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={offset}
                    className={cn(
                        'transition-[stroke-dashoffset] duration-500 ease-out',
                        variantColors[variant]
                    )}
                />
            </svg>

            {/* Center content */}
            <div className="absolute inset-0 flex items-center justify-center">
                {children ?? (showValue && (
                    <span className="text-sm font-semibold text-foreground">
                        {Math.round(clampedValue)}%
                    </span>
                ))}
            </div>
        </div>
    );
}
