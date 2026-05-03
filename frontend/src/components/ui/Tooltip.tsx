/**
 * Legacy compatibility - Re-export Radix Tooltip primitives
 * @deprecated Import from '@radix-ui/react-tooltip' or use '@/components/@cniap/ui' instead
 */


"use client";

import * as React from "react";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import { cn } from "@/lib/utils";

const TooltipProvider = TooltipPrimitive.Provider;
const Tooltip = TooltipPrimitive.Root;
const TooltipTrigger = TooltipPrimitive.Trigger;
const TooltipPortal = TooltipPrimitive.Portal;
const TooltipArrow = TooltipPrimitive.Arrow;

const TooltipContent = React.forwardRef<
    React.ElementRef<typeof TooltipPrimitive.Content>,
    React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>
>(({ className, sideOffset = 4, ...props }, ref) => (
    <TooltipPrimitive.Content
        ref={ref}
        sideOffset={sideOffset}
        className={cn(
            "z-50 overflow-hidden rounded-md border bg-popover px-3 py-1.5 text-sm text-popover-foreground shadow-md animate-in fade-in-0 zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2",
            className
        )}
        {...props}
    />
));
TooltipContent.displayName = TooltipPrimitive.Content.displayName;

// InfoTooltip - Convenience component for info icon tooltips
interface InfoTooltipProps {
    title?: string;
    content?: React.ReactNode;
    detail?: string;
    children?: React.ReactNode;
    className?: string;
}

const InfoTooltip: React.FC<InfoTooltipProps> = ({ title, content, detail, children, className }) => (
    <Tooltip>
        <TooltipTrigger asChild>
            {children || (
                <span className={cn("inline-flex items-center justify-center w-4 h-4 rounded-full bg-muted text-muted-foreground text-xs cursor-help", className)}>
                    ?
                </span>
            )}
        </TooltipTrigger>
        <TooltipContent className="max-w-xs">
            {title && <div className="font-semibold text-sm">{title}</div>}
            {content && <div className="text-xs" style={{ opacity: 0.8 }}>{content}</div>}
            {detail && <div className="text-xs mt-1" style={{ opacity: 0.6 }}>{detail}</div>}
        </TooltipContent>
    </Tooltip>
);

export {
    Tooltip,
    TooltipTrigger,
    TooltipContent,
    TooltipProvider,
    TooltipPortal,
    TooltipArrow,
    InfoTooltip,
    // Aliases for backwards compatibility  
    Tooltip as TooltipRoot,
};
