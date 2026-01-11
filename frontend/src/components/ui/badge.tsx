"use client"

import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
    "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
    {
        variants: {
            variant: {
                default:
                    "border-transparent bg-primary text-primary-foreground hover:bg-primary/80",
                secondary:
                    "border-transparent bg-secondary text-secondary-foreground hover:bg-secondary/80",
                destructive:
                    "border-transparent bg-destructive text-destructive-foreground hover:bg-destructive/80",
                outline: "text-foreground",
                success: "border-transparent bg-green-500/15 text-green-500 hover:bg-green-500/25",
                warning: "border-transparent bg-yellow-500/15 text-yellow-500 hover:bg-yellow-500/25",
                info: "border-transparent bg-blue-500/15 text-blue-500 hover:bg-blue-500/25",
                muted: "border-transparent bg-gray-500/15 text-gray-500 hover:bg-gray-500/25",
            },
        },
        defaultVariants: {
            variant: "default",
        },
    }
)

export interface BadgeProps
    extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {
    dot?: boolean
}

function Badge({ className, variant, dot, children, ...props }: BadgeProps) {
    return (
        <div className={cn(badgeVariants({ variant }), className)} {...props}>
            {dot && (
                <span
                    className="mr-1.5 h-1.5 w-1.5 rounded-full bg-current animate-pulse"
                />
            )}
            {children}
        </div>
    )
}

// =============================================================================
// STATUS INDICATOR COMPONENT (Legacy Compat)
// =============================================================================

type StatusType = "online" | "offline" | "warning" | "pending" | "unknown"

interface StatusProps {
    status: StatusType
    label?: string
    showDot?: boolean
    size?: "sm" | "md" | "lg"
}

const statusConfig: Record<StatusType, { color: string; label: string }> = {
    online: { color: "var(--color-success)", label: "Online" },
    offline: { color: "var(--color-danger)", label: "Offline" },
    warning: { color: "var(--color-warning)", label: "Warning" },
    pending: { color: "var(--color-accent)", label: "Pending" },
    unknown: { color: "var(--color-foreground-muted)", label: "Unknown" },
}

function Status({ status, label, showDot = true, size = "sm" }: StatusProps) {
    const config = statusConfig[status]
    const dotSize =
        size === "sm" ? "w-2 h-2" : size === "md" ? "w-2.5 h-2.5" : "w-3 h-3"
    const textSize =
        size === "sm" ? "text-xs" : size === "md" ? "text-sm" : "text-base"

    return (
        <div className="inline-flex items-center gap-2">
            {showDot && (
                <span
                    className={`${dotSize} rounded-full ${status === "online" ? "animate-pulse" : ""
                        }`}
                    style={{ backgroundColor: config.color }}
                />
            )}
            <span
                className={`font-medium ${textSize}`}
                style={{ color: config.color }}
            >
                {label || config.label}
            </span>
        </div>
    )
}

export { Badge, badgeVariants, Status }
