import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
    "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
    {
        variants: {
            variant: {
                default:
                    "border-transparent bg-primary text-primary-foreground hover:bg-[rgba(6,182,212,0.8)]",
                secondary:
                    "border-transparent bg-secondary text-secondary-foreground hover:bg-secondary/80",
                destructive:
                    "border-transparent bg-destructive text-destructive-foreground hover:bg-destructive/80",
                success:
                    "border-transparent bg-[rgba(16,185,129,0.15)] text-emerald-500 hover:bg-[rgba(16,185,129,0.25)]",
                warning:
                    "border-transparent bg-amber-500/15 text-amber-500 hover:bg-amber-500/25",
                info: "border-transparent bg-[rgba(14,165,233,0.15)] text-sky-500 hover:bg-[rgba(14,165,233,0.25)]",
                muted: "border-transparent bg-secondary text-muted-foreground hover:bg-secondary/80",
                outline: "text-foreground",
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
    variant?: "default" | "secondary" | "destructive" | "success" | "warning" | "info" | "muted" | "outline" | null;
}

function Badge({ className, variant, ...props }: BadgeProps) {
    return (
        <div className={cn(badgeVariants({ variant }), className)} {...props} />
    )
}

export { Badge, badgeVariants }
