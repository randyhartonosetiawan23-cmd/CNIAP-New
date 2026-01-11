/**
 * @cniap/ui - Tabs Component
 * Accessible tabs with permission guards
 */

'use client';

import React from 'react';
import * as TabsPrimitive from '@radix-ui/react-tabs';
import { cn } from '@/lib/utils';
import { useAuth, type Permission } from '../hooks/useAuth';

// =============================================================================
// TYPES
// =============================================================================

export interface TabsProps {
    /** Default selected tab value */
    defaultValue?: string;
    /** Controlled value */
    value?: string;
    /** Called when tab changes */
    onValueChange?: (value: string) => void;
    /** Tab items */
    children: React.ReactNode;
    /** Full width tabs */
    fullWidth?: boolean;
    /** Visual variant */
    variant?: 'default' | 'pills' | 'underline';
    /** Size */
    size?: 'sm' | 'md' | 'lg';
    /** Custom className */
    className?: string;
}

export interface TabProps {
    /** Tab value (must match TabPanel value) */
    value: string;
    /** Tab label */
    children: React.ReactNode;
    /** Disabled state */
    disabled?: boolean;
    /** Required permission to view this tab */
    requiredPermission?: Permission;
    /** Icon before label */
    icon?: React.ReactNode;
}

export interface TabPanelProps {
    /** Panel value (must match Tab value) */
    value: string;
    /** Panel content */
    children: React.ReactNode;
    /** Custom className */
    className?: string;
    /** Required permission to view content */
    requiredPermission?: Permission;
}

// =============================================================================
// ROOT COMPONENT
// =============================================================================

export function Tabs({
    defaultValue,
    value,
    onValueChange,
    children,
    fullWidth = false,
    variant = 'default',
    size = 'md',
    className,
}: TabsProps) {
    return (
        <TabsPrimitive.Root
            defaultValue={defaultValue}
            value={value}
            onValueChange={onValueChange}
            className={cn('w-full', className)}
        >
            <TabsContext.Provider value={{ fullWidth, variant, size }}>
                {children}
            </TabsContext.Provider>
        </TabsPrimitive.Root>
    );
}

// =============================================================================
// CONTEXT
// =============================================================================

const TabsContext = React.createContext<{
    fullWidth: boolean;
    variant: 'default' | 'pills' | 'underline';
    size: 'sm' | 'md' | 'lg';
}>({
    fullWidth: false,
    variant: 'default',
    size: 'md',
});

// =============================================================================
// TAB LIST
// =============================================================================

export function TabList({ children, className }: { children: React.ReactNode; className?: string }) {
    const { variant, fullWidth } = React.useContext(TabsContext);

    return (
        <TabsPrimitive.List
            className={cn(
                'flex',

                // Variant styles
                variant === 'default' && 'border-b border-border gap-1',
                variant === 'pills' && 'bg-surface-highlight/50 p-1 rounded-lg gap-1',
                variant === 'underline' && 'border-b border-border',

                // Full width
                fullWidth && 'w-full',

                className
            )}
        >
            {children}
        </TabsPrimitive.List>
    );
}

// =============================================================================
// TAB TRIGGER
// =============================================================================

export function Tab({
    value,
    children,
    disabled = false,
    requiredPermission,
    icon,
}: TabProps) {
    const { hasPermission } = useAuth();
    const { variant, size, fullWidth } = React.useContext(TabsContext);

    // Permission check (Zero Trust)
    const hasAccess = requiredPermission
        ? hasPermission(requiredPermission)
        : true;

    // Hide tab if no permission
    if (!hasAccess) {
        return null;
    }

    const sizeClasses = {
        sm: 'px-3 py-1.5 text-xs',
        md: 'px-4 py-2 text-sm',
        lg: 'px-5 py-2.5 text-base',
    };

    return (
        <TabsPrimitive.Trigger
            value={value}
            disabled={disabled}
            className={cn(
                // Base
                'inline-flex items-center justify-center gap-2',
                'font-medium transition-all duration-150',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30',
                'disabled:opacity-50 disabled:cursor-not-allowed',

                // Size
                sizeClasses[size],

                // Full width
                fullWidth && 'flex-1',

                // Variant styles
                variant === 'default' && [
                    'border-b-2 border-transparent -mb-px',
                    'text-foreground-muted hover:text-foreground',
                    'data-[state=active]:border-primary data-[state=active]:text-primary',
                ],
                variant === 'pills' && [
                    'rounded-md',
                    'text-foreground-muted hover:text-foreground hover:bg-surface',
                    'data-[state=active]:bg-surface data-[state=active]:text-foreground data-[state=active]:shadow-sm',
                ],
                variant === 'underline' && [
                    'border-b-2 border-transparent -mb-px',
                    'text-foreground-muted hover:text-foreground',
                    'data-[state=active]:border-primary data-[state=active]:text-primary',
                ],
            )}
        >
            {icon}
            {children}
        </TabsPrimitive.Trigger>
    );
}

// =============================================================================
// TAB PANEL
// =============================================================================

export function TabPanel({
    value,
    children,
    className,
    requiredPermission,
}: TabPanelProps) {
    const { hasPermission } = useAuth();

    // Permission check
    const hasAccess = requiredPermission
        ? hasPermission(requiredPermission)
        : true;

    if (!hasAccess) {
        return (
            <TabsPrimitive.Content value={value} className={cn('mt-4', className)}>
                <div className="py-8 text-center text-foreground-muted">
                    You do not have permission to view this content.
                </div>
            </TabsPrimitive.Content>
        );
    }

    return (
        <TabsPrimitive.Content
            value={value}
            className={cn(
                'mt-4',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:ring-offset-2',
                className
            )}
        >
            {children}
        </TabsPrimitive.Content>
    );
}

// Attach sub-components
Tabs.List = TabList;
Tabs.Tab = Tab;
Tabs.Panel = TabPanel;
