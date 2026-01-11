/**
 * @cniap/ui - Tooltip Component
 * Accessible tooltip with XSS protection
 */

'use client';

import React from 'react';
import * as TooltipPrimitive from '@radix-ui/react-tooltip';
import { cn } from '@/lib/utils';
import { escapeHtml } from '../utils/security';

// =============================================================================
// TYPES
// =============================================================================

export interface TooltipProps {
    /** Trigger element */
    children: React.ReactNode;
    /** Tooltip content (will be sanitized if string) */
    content: React.ReactNode;
    /** Tooltip position */
    side?: 'top' | 'right' | 'bottom' | 'left';
    /** Alignment */
    align?: 'start' | 'center' | 'end';
    /** Delay before showing (ms) */
    delay?: number;
    /** Skip delay on open */
    skipDelayDuration?: number;
}

// =============================================================================
// PROVIDER (Must wrap app)
// =============================================================================

export function TooltipProvider({ children }: { children: React.ReactNode }) {
    return (
        <TooltipPrimitive.Provider delayDuration={300} skipDelayDuration={0}>
            {children}
        </TooltipPrimitive.Provider>
    );
}

// =============================================================================
// COMPONENT
// =============================================================================

export function Tooltip({
    children,
    content,
    side = 'top',
    align = 'center',
    delay = 300,
}: TooltipProps) {
    // Sanitize string content
    const safeContent = typeof content === 'string'
        ? escapeHtml(content)
        : content;

    return (
        <TooltipPrimitive.Root delayDuration={delay}>
            <TooltipPrimitive.Trigger asChild>
                {children}
            </TooltipPrimitive.Trigger>

            <TooltipPrimitive.Portal>
                <TooltipPrimitive.Content
                    side={side}
                    align={align}
                    sideOffset={4}
                    className={cn(
                        'z-50 px-3 py-1.5 rounded-md',
                        'bg-foreground text-background',
                        'text-xs font-medium',
                        'shadow-md',
                        'animate-in fade-in-0 zoom-in-95',
                        'data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95'
                    )}
                >
                    {typeof safeContent === 'string' ? (
                        <span dangerouslySetInnerHTML={{ __html: safeContent }} />
                    ) : (
                        safeContent
                    )}
                    <TooltipPrimitive.Arrow className="fill-foreground" />
                </TooltipPrimitive.Content>
            </TooltipPrimitive.Portal>
        </TooltipPrimitive.Root>
    );
}
