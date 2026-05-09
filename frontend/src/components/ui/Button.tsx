import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { IconLoader2 as Loader2 } from "@tabler/icons-react"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
    "inline-flex items-center justify-center whitespace-nowrap rounded-none text-sm font-bold tracking-tight transition-all duration-200 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-40 active:scale-[0.98]",
    {
        variants: {
            variant: {
                default: "bg-primary text-primary-foreground hover:bg-primary/90 border border-transparent shadow-none",
                destructive:
                    "bg-destructive text-destructive-foreground hover:bg-destructive/90 border border-transparent",
                outline:
                    "border border-border bg-transparent hover:bg-surface-highlight hover:text-foreground text-foreground-muted hover:border-border-strong",
                secondary:
                    "bg-surface-2 text-foreground-secondary hover:bg-surface-highlight border border-border hover:border-border-strong hover:text-foreground",
                ghost: "hover:bg-surface-highlight hover:text-foreground text-foreground-muted border border-transparent hover:border-border",
                link: "text-foreground-muted underline-offset-4 hover:underline hover:text-foreground",
            },
            size: {
                default: "h-11 px-6 py-2.5",
                sm: "h-9 px-4 text-[10px]",
                lg: "h-12 px-10 text-base",
                icon: "h-10 w-10",
            },
        },
        defaultVariants: {
            variant: "default",
            size: "default",
        },
    }
)

export interface ButtonProps
    extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
    asChild?: boolean;
    isLoading?: boolean;
    leftIcon?: React.ReactNode;
    rightIcon?: React.ReactNode;
    variant?: "default" | "destructive" | "outline" | "secondary" | "ghost" | "link" | null;
    size?: "default" | "sm" | "lg" | "icon" | null;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
    ({ className, variant, size, asChild = false, isLoading, leftIcon, rightIcon, children, disabled, ...props }, ref) => {
        const Comp = asChild ? Slot : "button"

        // When using Slot (asChild) the child must accept props — React.Fragment does not.
        // Use a single wrapper element when asChild is true so Radix Slot can clone it.
        const content = asChild ? (
            <span className="inline-flex items-center gap-2">
                {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {!isLoading && leftIcon && <span className="mr-2">{leftIcon}</span>}
                {children}
                {!isLoading && rightIcon && <span className="ml-2">{rightIcon}</span>}
            </span>
        ) : (
            <>
                {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {!isLoading && leftIcon && <span className="mr-2">{leftIcon}</span>}
                {children}
                {!isLoading && rightIcon && <span className="ml-2">{rightIcon}</span>}
            </>
        );

        return (
            <Comp
                className={cn(buttonVariants({ variant, size, className }))}
                ref={ref}
                disabled={disabled || isLoading}
                {...props}
            >
                {content}
            </Comp>
        )
    }
)
Button.displayName = "Button"

export { Button, buttonVariants }
