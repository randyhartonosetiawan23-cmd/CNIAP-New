import React from "react";
import { cn } from "@/lib/utils";

interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
    variant?: "glass" | "solid" | "neon" | "gradient";
    hoverEffect?: boolean;
    glowOnHover?: boolean;
}

/**
 * Enterprise "GlassCard" Component
 * Uses the new semantic variables for theme-aware glassmorphism.
 * 
 * Variants:
 * - glass: Default glassmorphism with subtle blur
 * - solid: Opaque background, minimal effects
 * - neon: Enhanced glow with primary color accent
 * - gradient: Premium gradient border animation on hover
 */
export const GlassCard = React.forwardRef<HTMLDivElement, GlassCardProps>(
    ({ className, variant = "glass", hoverEffect = true, glowOnHover = false, children, ...props }, ref) => {
        return (
            <div
                ref={ref}
                className={cn(
                    "relative overflow-hidden rounded-xl border transition-all duration-300",
                    // Base variants
                    variant === "glass" && [
                        "bg-surface/70 backdrop-blur-xl border-border",
                        "shadow-lg shadow-black/5"
                    ],
                    variant === "solid" && [
                        "bg-surface border-border",
                        "shadow-sm"
                    ],
                    variant === "neon" && [
                        "bg-surface/80 backdrop-blur-2xl border-primary/20",
                        "shadow-[0_0_15px_rgba(var(--color-primary),0.1)]"
                    ],
                    variant === "gradient" && [
                        "bg-surface/70 backdrop-blur-xl",
                        "border-transparent",
                        "bg-clip-padding",
                        "before:absolute before:inset-0 before:-z-10 before:rounded-xl before:p-[1px]",
                        "before:bg-gradient-to-br before:from-primary/30 before:via-transparent before:to-accent/30",
                        "before:opacity-0 hover:before:opacity-100 before:transition-opacity before:duration-500"
                    ],
                    // Hover effects
                    hoverEffect && [
                        "hover:-translate-y-1 hover:border-primary/30",
                        "hover:shadow-[0_10px_20px_-5px_rgba(0,0,0,0.15)]",
                        "after:absolute after:inset-0 after:bg-gradient-to-b after:from-white/5 after:to-transparent after:opacity-0 hover:after:opacity-100 after:transition-opacity after:pointer-events-none"
                    ],
                    // Glow on hover (optional premium effect)
                    glowOnHover && [
                        "hover:shadow-[0_0_30px_-5px_var(--color-primary)]"
                    ],
                    className
                )}
                {...props}
            >
                {children}
            </div>
        );
    }
);
GlassCard.displayName = "GlassCard";

