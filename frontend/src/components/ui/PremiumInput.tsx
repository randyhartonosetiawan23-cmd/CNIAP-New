import React from "react";
import { cn } from "@/lib/utils";

export interface PremiumInputProps
    extends React.InputHTMLAttributes<HTMLInputElement> {
    label?: string;
    error?: string;
    icon?: React.ReactNode;
}

export const PremiumInput = React.forwardRef<HTMLInputElement, PremiumInputProps>(
    ({ className, type, label, error, icon, ...props }, ref) => {
        return (
            <div className="group relative w-full space-y-1">
                {label && (
                    <label className="text-xs font-semibold uppercase tracking-wider text-foreground-muted transition-colors group-focus-within:text-primary">
                        {label}
                    </label>
                )}
                <div className="relative flex items-center">
                    {icon && (
                        <div className="absolute left-3 text-foreground-muted transition-colors group-focus-within:text-primary">
                            {icon}
                        </div>
                    )}
                    <input
                        type={type}
                        className={cn(
                            "flex h-10 w-full rounded-lg border border-border bg-background/50 px-3 py-2 text-sm text-foreground placeholder:text-foreground-muted/50 focus:outline-none focus:ring-1 disabled:cursor-not-allowed disabled:opacity-50",
                            "transition-all duration-200",
                            "focus:border-primary focus:ring-primary focus:shadow-[0_0_8px_var(--color-primary-glow)]",
                            icon && "pl-10",
                            error && "border-danger focus:border-danger focus:ring-danger",
                            className
                        )}
                        ref={ref}
                        {...props}
                    />
                </div>
                {error && (
                    <p className="text-xs font-medium text-danger animate-slide-down">
                        {error}
                    </p>
                )}
            </div>
        );
    }
);
PremiumInput.displayName = "PremiumInput";
