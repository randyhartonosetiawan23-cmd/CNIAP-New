// [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Remove tooltip scale transitions from the already-flat shared tooltip surface.
// REASON  : Informational overlays should not use zoom motion in the enterprise shell.
// IMPACT  : Tooltip presentation only; trigger, timing, and accessible tooltip semantics remain unchanged.
// REF     : UI-GLOBAL-SHELL-CONSISTENCY-2026-09-18

// [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Normalize shared tooltip surfaces and readable text tokens with the NAS shell.
// REASON  : Tooltips still used blur, heavy elevation, and hardcoded colors unrelated to their informational role.
// IMPACT  : Tooltip presentation only; trigger, timing, and accessible tooltip semantics remain unchanged.
// REF     : UI-CONSISTENCY-AUDIT-2026-09-18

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
 <TooltipPortal>
 <TooltipPrimitive.Content
 ref={ref}
 sideOffset={sideOffset}
 className={cn(
  "z-50 max-w-[280px] overflow-hidden rounded-none border border-border bg-surface-1 px-2.5 py-1.5 text-[11px] font-medium leading-relaxed text-foreground shadow-panel-soft animate-in fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 select-none",
 className
 )}
 {...props}
 />
 </TooltipPortal>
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
 <Tooltip delayDuration={50}>
 <TooltipTrigger asChild>
 {children || (
 <span className={cn("inline-flex items-center justify-center w-4 h-4 rounded-full bg-muted text-muted-foreground text-xs cursor-help", className)}>
 ?
 </span>
 )}
 </TooltipTrigger>
 <TooltipContent className="max-w-xs">
 {title && <div className="font-semibold text-[12px] text-foreground mb-1">{title}</div>}
 {content && <div className="text-[11px] text-foreground-secondary">{content}</div>}
 {detail && <div className="text-[10px] text-muted-foreground mt-1.5 leading-snug">{detail}</div>}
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
