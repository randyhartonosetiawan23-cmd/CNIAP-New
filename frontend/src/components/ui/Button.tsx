// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Route Tabler icon imports through the application icon registry.
// REASON  : Keep the external icon package behind one frontend-owned boundary.
// IMPACT  : Frontend icon source boundary only; component behavior remains unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17

// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Remove the shared interaction scale transform and limit button transitions to color changes.
// REASON  : Physical scaling caused layout jitter across dense enterprise tables and contradicted the NAS interaction baseline.
// IMPACT  : Shared button interaction styling; disabled, variant, size, and loading contracts remain unchanged.
// REF     : UI-AUDIT-NAS-BASELINE-2026-09-16

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Move the default action variant to a dedicated neutral action token.
// REASON  : Blue is reserved for information and telemetry; primary controls need the shared off-white enterprise treatment.
// IMPACT  : Default Button presentation only; destructive, outline, secondary, ghost, link, and interaction behavior remain unchanged.
// REF     : UI-ACTION-TOKEN-2026-09-17

import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { IconLoader2 as Loader2 } from "@/lib/icons"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
 "inline-flex items-center justify-center whitespace-nowrap rounded-none text-sm font-bold tracking-tight transition-colors duration-200 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-40",
 {
 variants: {
 variant: {
  default: "bg-action-primary text-action-primary-foreground hover:bg-action-primary/90 border border-transparent shadow-none",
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
