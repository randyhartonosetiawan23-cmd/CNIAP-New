import React from "react";
import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";

interface GlassButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: "primary" | "secondary" | "outline" | "ghost" | "danger" | "glass";
    size?: "sm" | "md" | "lg" | "icon";
    isLoading?: boolean;
}

export const GlassButton = React.forwardRef<HTMLButtonElement, GlassButtonProps>(
    ({ className, variant = "primary", size = "md", isLoading, children, disabled, ...props }, ref) => {
        return (
            <button
                ref={ref}
                disabled={disabled || isLoading}
                className={cn(
                    "inline-flex items-center justify-center rounded-lg font-medium transition-all duration-200 active:scale-95 disabled:pointer-events-none disabled:opacity-50",
                    // Sizes
                    size === "sm" && "h-8 px-3 text-xs",
                    size === "md" && "h-10 px-4 py-2 text-sm",
                    size === "lg" && "h-12 px-6 text-base",
                    size === "icon" && "h-10 w-10",

                    // Variants
                    variant === "primary" && [
                        "bg-primary text-primary-foreground border border-transparent",
                        "hover:bg-primary-hover hover:shadow-[0_0_15px_var(--color-primary-glow)]",
                        "relative overflow-hidden"
                    ],
                    variant === "secondary" && [
                        "bg-surface-highlight text-foreground border border-border",
                        "hover:bg-border hover:brightness-110"
                    ],
                    variant === "outline" && [
                        "bg-transparent border border-border text-foreground",
                        "hover:bg-surface-highlight hover:border-primary/50 hover:text-primary"
                    ],
                    variant === "ghost" && [
                        "bg-transparent text-foreground hover:bg-surface-highlight"
                    ],
                    variant === "danger" && [
                        "bg-danger text-white border border-transparent",
                        "hover:bg-danger/90 hover:shadow-[0_0_15px_rgba(239,68,68,0.4)]"
                    ],
                    variant === "glass" && [
                        "bg-surface/50 backdrop-blur-md border border-white/10 text-foreground",
                        "hover:bg-surface/70 hover:border-white/20"
                    ],
                    className
                )}
                {...props}
            >
                {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {children}
            </button>
        );
    }
);
GlassButton.displayName = "GlassButton";
