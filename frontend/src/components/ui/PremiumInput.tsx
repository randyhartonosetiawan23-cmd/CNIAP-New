import React from "react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";

export interface PremiumInputProps
    extends React.InputHTMLAttributes<HTMLInputElement> {
    label?: string;
    error?: string;
    icon?: React.ReactNode;
}

/**
 * @deprecated Use canonical <Input> and <Label> instead.
 * This component is kept for backward compatibility but styled to match the new design system.
 */
export const PremiumInput = React.forwardRef<HTMLInputElement, PremiumInputProps>(
    ({ className, type, label, error, icon, ...props }, ref) => {
        return (
            <div className="space-y-2 w-full">
                {label && (
                    <Label className={cn(error && "text-destructive")}>
                        {label}
                    </Label>
                )}
                <div className="relative">
                    {icon && (
                        <div className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none">
                            {icon}
                        </div>
                    )}
                    <Input
                        ref={ref}
                        type={type}
                        className={cn(
                            icon && "pl-9",
                            error && "border-destructive focus-visible:ring-destructive",
                            className
                        )}
                        {...props}
                    />
                </div>
                {error && (
                    <p className="text-[0.8rem] font-medium text-destructive">
                        {error}
                    </p>
                )}
            </div>
        );
    }
);
PremiumInput.displayName = "PremiumInput";

