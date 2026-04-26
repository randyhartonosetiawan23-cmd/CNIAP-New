import React from "react";
import { cn } from "@/lib/utils";

export type StatusVariant = "success" | "warning" | "danger" | "info" | "neutral";

interface StatusBadgeProps {
    status: StatusVariant | string; // Allow string for flexibility
    label?: string;
    pulse?: boolean;
    className?: string;
    size?: "sm" | "md";
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
    status,
    label,
    pulse = false,
    className,
    size = "md",
}) => {
    // Normalize status to variant
    const getVariant = (s: string): StatusVariant => {
        const lower = s.toLowerCase();
        if (["active", "online", "up", "success", "connected"].includes(lower)) return "success";
        if (["warning", "degraded", "slow"].includes(lower)) return "warning";
        if (["error", "down", "offline", "danger", "critical"].includes(lower)) return "danger";
        if (["info", "running"].includes(lower)) return "info";
        return "neutral";
    };

    const variant = getVariant(status);

    return (
        <div
            className={cn(
                "inline-flex items-center gap-2 rounded-full border px-2.5 py-0.5 font-medium transition-colors",
                size === "sm" && "text-xs px-2 py-0",
                size === "md" && "text-sm",

                variant === "success" && "border-success/20 bg-success/10 text-success",
                variant === "warning" && "border-warning/20 bg-warning/10 text-warning",
                variant === "danger" && "border-danger/20 bg-danger/10 text-danger",
                variant === "info" && "border-info/20 bg-info/10 text-info",
                variant === "neutral" && "border-border bg-surface-highlight text-foreground-muted",
                className
            )}
        >
            <span className="relative flex h-2 w-2">
                {pulse && (
                    <span
                        className={cn(
                            "absolute inline-flex h-full w-full animate-ping rounded-full opacity-[0.75]",
                            variant === "success" && "bg-success",
                            variant === "warning" && "bg-warning",
                            variant === "danger" && "bg-danger",
                            variant === "info" && "bg-info",
                        )}
                    />
                )}
                <span
                    className={cn(
                        "relative inline-flex h-2 w-2 rounded-full",
                        variant === "success" && "bg-success",
                        variant === "warning" && "bg-warning",
                        variant === "danger" && "bg-danger",
                        variant === "info" && "bg-info",
                        variant === "neutral" && "bg-foreground-muted"
                    )}
                />
            </span>
            {label || status}
        </div>
    );
};
