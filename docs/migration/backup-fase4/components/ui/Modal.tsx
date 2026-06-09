"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/Dialog";

/**
 * CNIAP Unified Modal Component
 * Now fully backed by Radix Dialog for accessibility and performance.
 * Follows the 2026 Engineering Integrity standard.
 */

interface ModalProps {
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
    title?: React.ReactNode;
    subtitle?: React.ReactNode;
    children?: React.ReactNode;
    className?: string;
    size?: "sm" | "md" | "lg" | "xl" | "2xl" | "full";
    // Legacy support props
    isOpen?: boolean;
    onClose?: () => void;
}

const sizeMap = {
    sm: "sm:max-w-sm",
    md: "sm:max-w-md",
    lg: "sm:max-w-lg",
    xl: "sm:max-w-xl",
    "2xl": "sm:max-w-2xl",
    full: "sm:max-w-[95vw] h-[95vh]",
};

export function Modal({
    open,
    onOpenChange,
    isOpen,
    onClose,
    title,
    subtitle,
    children,
    className,
    size = "lg",
}: ModalProps) {
    // Sync legacy props with Radix state
    const isDialogOpen = open !== undefined ? open : isOpen;
    const handleOpenChange = (val: boolean) => {
        if (onOpenChange) onOpenChange(val);
        if (!val && onClose) onClose();
    };

    return (
        <Dialog open={isDialogOpen} onOpenChange={handleOpenChange}>
            <DialogContent
                className={cn(
                    sizeMap[size],
                    "p-0 gap-0 overflow-hidden border-border bg-background shadow-none rounded-none flex flex-col",
                    "h-auto max-h-[98vh]",
                    className
                )}
            >
                {(title || subtitle) && (
                    <DialogHeader className="flex-none p-6 border-b border-border bg-surface-1/50">
                        {title && (
                            <DialogTitle className="text-xl font-bold tracking-tight text-foreground uppercase">
                                {title}
                            </DialogTitle>
                        )}
                        {subtitle ? (
                            <DialogDescription className="text-[10px] text-foreground-muted font-bold uppercase tracking-widest mt-1.5">
                                {subtitle}
                            </DialogDescription>
                        ) : (
                            <DialogDescription className="sr-only">
                                Modal content for {typeof title === 'string' ? title : 'dialog'}
                            </DialogDescription>
                        )}
                    </DialogHeader>
                )}

                <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar max-h-[85vh]">
                    {children}
                </div>
            </DialogContent>
        </Dialog>
    );
}

export function ModalBody({ children, className }: { children: React.ReactNode; className?: string }) {
    return (
        <div className={cn("p-6 bg-surface-0", className)}>
            {children}
        </div>
    );
}

export function ModalFooter({ children, className }: { children: React.ReactNode; className?: string }) {
    return (
        <div className={cn("p-6 border-t border-border bg-surface-1/50 flex items-center justify-end gap-3", className)}>
            {children}
        </div>
    );
}

// Composition API
Modal.Body = ModalBody;
Modal.Footer = ModalFooter;

export default Modal;
