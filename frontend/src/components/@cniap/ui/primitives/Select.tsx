/**
 * @cniap/ui - Secure Select Component
 * Enterprise-grade select with permission guards
 * 
 * @security OWASP-A03:2021 Injection Prevention
 */

'use client';

import React, { useId } from 'react';
import * as SelectPrimitive from '@radix-ui/react-select';
import { cn } from '@/lib/utils';
import { Check, ChevronDown, ChevronUp, Loader2 } from 'lucide-react';
import { useAuth, type Permission } from '../hooks/useAuth';
import { escapeHtml } from '../utils/security';

// =============================================================================
// TYPES
// =============================================================================

export interface SelectOption {
    value: string;
    label: string;
    disabled?: boolean;
    /** Group this option belongs to */
    group?: string;
}

export interface SelectProps {
    /** Selected value */
    value?: string;
    /** Called when value changes (sanitized) */
    onChange?: (value: string) => void;
    /** Options to display */
    options: SelectOption[];
    /** Placeholder text */
    placeholder?: string;
    /** Label text */
    label?: string;
    /** Helper text */
    hint?: string;
    /** Error message */
    error?: string;
    /** Disabled state */
    disabled?: boolean;
    /** Loading state */
    loading?: boolean;
    /** Required field */
    required?: boolean;
    /** Required permission to interact */
    requiredPermission?: Permission;
    /** Enable search/filter */
    searchable?: boolean;
    /** Custom className */
    className?: string;
}

// =============================================================================
// COMPONENT
// =============================================================================

export function Select({
    value,
    onChange,
    options,
    placeholder = 'Select...',
    label,
    hint,
    error,
    disabled = false,
    loading = false,
    required = false,
    requiredPermission,
    className,
}: SelectProps) {
    const id = useId();
    const { hasPermission } = useAuth();

    // Permission check (Zero Trust)
    const hasAccess = requiredPermission
        ? hasPermission(requiredPermission)
        : true;

    const isDisabled = disabled || loading || !hasAccess;

    // Group options
    const groupedOptions = React.useMemo(() => {
        const groups: Record<string, SelectOption[]> = {};
        const ungrouped: SelectOption[] = [];

        for (const option of options) {
            if (option.group) {
                if (!groups[option.group]) groups[option.group] = [];
                groups[option.group].push(option);
            } else {
                ungrouped.push(option);
            }
        }

        return { groups, ungrouped };
    }, [options]);

    // Handle value change with sanitization
    const handleValueChange = (newValue: string) => {
        // Validate that value is from our options (prevent injection)
        const validOption = options.find(opt => opt.value === newValue);
        if (!validOption) {
            console.warn('[Security] Invalid select value rejected:', newValue);
            return;
        }
        onChange?.(newValue);
    };

    return (
        <div className="space-y-1.5">
            {/* Label */}
            {label && (
                <label
                    htmlFor={id}
                    className="block text-sm font-medium text-foreground"
                >
                    {label}
                    {required && (
                        <span className="text-danger ml-1" aria-hidden="true">*</span>
                    )}
                </label>
            )}

            <SelectPrimitive.Root
                value={value}
                onValueChange={handleValueChange}
                disabled={isDisabled}
            >
                <SelectPrimitive.Trigger
                    id={id}
                    aria-invalid={Boolean(error)}
                    className={cn(
                        // Base
                        'inline-flex items-center justify-between w-full',
                        'px-3 py-2 rounded-lg text-sm',
                        'bg-surface border transition-all duration-150',

                        // States
                        error
                            ? 'border-danger focus:ring-danger/30'
                            : 'border-border focus:border-primary focus:ring-primary/30',

                        // Focus
                        'focus:outline-none focus:ring-2 focus:ring-offset-1',

                        // Disabled
                        'disabled:opacity-50 disabled:cursor-not-allowed',

                        // Placeholder
                        !value && 'text-foreground-muted',

                        className
                    )}
                >
                    <SelectPrimitive.Value placeholder={placeholder} />
                    <SelectPrimitive.Icon>
                        {loading ? (
                            <Loader2 className="h-4 w-4 animate-spin text-foreground-muted" />
                        ) : (
                            <ChevronDown className="h-4 w-4 text-foreground-muted" />
                        )}
                    </SelectPrimitive.Icon>
                </SelectPrimitive.Trigger>

                <SelectPrimitive.Portal>
                    <SelectPrimitive.Content
                        className={cn(
                            'relative z-50 min-w-[8rem] overflow-hidden',
                            'rounded-lg border border-border',
                            'bg-surface shadow-lg',
                            'animate-in fade-in-0 zoom-in-95'
                        )}
                        position="popper"
                        sideOffset={4}
                    >
                        <SelectPrimitive.ScrollUpButton className="flex items-center justify-center h-6 bg-surface">
                            <ChevronUp className="h-4 w-4" />
                        </SelectPrimitive.ScrollUpButton>

                        <SelectPrimitive.Viewport className="p-1">
                            {/* Ungrouped options */}
                            {groupedOptions.ungrouped.map((option) => (
                                <SelectItem key={option.value} option={option} />
                            ))}

                            {/* Grouped options */}
                            {Object.entries(groupedOptions.groups).map(([group, opts]) => (
                                <SelectPrimitive.Group key={group}>
                                    <SelectPrimitive.Label className="px-2 py-1.5 text-xs font-semibold text-foreground-muted uppercase tracking-wider">
                                        {escapeHtml(group)}
                                    </SelectPrimitive.Label>
                                    {opts.map((option) => (
                                        <SelectItem key={option.value} option={option} />
                                    ))}
                                </SelectPrimitive.Group>
                            ))}
                        </SelectPrimitive.Viewport>

                        <SelectPrimitive.ScrollDownButton className="flex items-center justify-center h-6 bg-surface">
                            <ChevronDown className="h-4 w-4" />
                        </SelectPrimitive.ScrollDownButton>
                    </SelectPrimitive.Content>
                </SelectPrimitive.Portal>
            </SelectPrimitive.Root>

            {/* Helper text / Error */}
            {(error || hint) && (
                <p className={cn(
                    'text-xs',
                    error ? 'text-danger' : 'text-foreground-muted'
                )}>
                    {error ?? hint}
                </p>
            )}
        </div>
    );
}

// =============================================================================
// SELECT ITEM
// =============================================================================

function SelectItem({ option }: { option: SelectOption }) {
    return (
        <SelectPrimitive.Item
            value={option.value}
            disabled={option.disabled}
            className={cn(
                'relative flex items-center px-2 py-1.5 pl-8 rounded-md text-sm',
                'cursor-pointer select-none outline-none',
                'transition-colors',
                'focus:bg-primary/10 focus:text-primary',
                'data-[disabled]:opacity-50 data-[disabled]:pointer-events-none'
            )}
        >
            <SelectPrimitive.ItemIndicator className="absolute left-2">
                <Check className="h-4 w-4 text-primary" />
            </SelectPrimitive.ItemIndicator>
            <SelectPrimitive.ItemText>
                {escapeHtml(option.label)}
            </SelectPrimitive.ItemText>
        </SelectPrimitive.Item>
    );
}
