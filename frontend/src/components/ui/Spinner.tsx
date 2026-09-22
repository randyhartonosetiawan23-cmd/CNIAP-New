// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Route icon imports through the application icon registry.
// REASON  : Centralize Tabler icon usage behind the application icon registry.
// IMPACT  : Frontend icon source boundary only; component behavior remains unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17

"use client"

import * as React from "react"
import { Loader2 } from "@/lib/icons"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const spinnerVariants = cva("animate-spin text-muted-foreground", {
 variants: {
 size: {
 sm: "h-4 w-4",
 md: "h-6 w-6",
 lg: "h-8 w-8",
 xl: "h-12 w-12",
 },
 },
 defaultVariants: {
 size: "md",
 },
})

export interface SpinnerProps
 extends React.HTMLAttributes<SVGSVGElement>,
 VariantProps<typeof spinnerVariants> { }

function Spinner({ className, size, ...props }: SpinnerProps) {
 return (
 <Loader2 className={cn(spinnerVariants({ size }), className)} {...props} />
 )
}

export { Spinner, spinnerVariants }
