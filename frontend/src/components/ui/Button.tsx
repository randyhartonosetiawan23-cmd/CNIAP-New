import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { IconLoader2 as Loader2 } from "@tabler/icons-react"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
    "inline-flex items-center justify-center whitespace-nowrap rounded-none text-sm font-black uppercase tracking-widest transition-all duration-200 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-zinc-600 focus-visible:ring-offset-1 focus-visible:ring-offset-zinc-950 disabled:pointer-events-none disabled:opacity-40 active:scale-[0.98]",
    {
        variants: {
            variant: {
                default: "bg-zinc-300 text-zinc-950 hover:bg-zinc-400 hover:text-zinc-950 border border-transparent shadow-none",
                destructive:
                    "bg-rose-950 text-zinc-300 hover:bg-rose-900 border border-transparent",
                outline:
                    "border border-zinc-800 bg-transparent hover:bg-zinc-900 hover:text-zinc-200 text-zinc-300 hover:border-zinc-700",
                secondary:
                    "bg-zinc-900 text-zinc-300 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-700 hover:text-zinc-200",
                ghost: "hover:bg-zinc-900 hover:text-zinc-200 text-zinc-300 border border-transparent hover:border-zinc-800",
                link: "text-zinc-300 underline-offset-4 hover:underline hover:text-zinc-200",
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
