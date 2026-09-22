// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Normalize the shared textarea to the same flat surface and focus behavior as Input.
// REASON  : Textareas were the remaining shared form control using glassmorphism, rounded-xl geometry, and transition-all.
// IMPACT  : Shared textarea forms across authenticated pages.
// REF     : UI-CONSISTENCY-AUDIT-2026-09-17

"use client"

import * as React from "react"

import { cn } from "@/lib/utils"

export interface TextareaProps
 extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
 label?: string
 error?: string
 helperText?: string
 containerClassName?: string
}

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
 (
 {
 className,
 containerClassName,
 label,
 error,
 helperText,
 id,
 rows = 3,
 ...props
 },
 ref
 ) => {
 const textareaId = id || label?.toLowerCase().replace(/\s+/g, "-")

 return (
 <div className={cn("space-y-1.5", containerClassName)}>
 {label && (
 <label
 htmlFor={textareaId}
 className="text-xs font-semibold text-foreground/70 tracking-wider block"
 >
 {label}
 {props.required && (
 <span className="text-destructive ml-0.5">*</span>
 )}
 </label>
 )}

 <textarea
 ref={ref}
 id={textareaId}
 rows={rows}
 className={cn(
 "flex min-h-20 w-full rounded-none border border-input bg-surface-1 px-3 py-3 text-sm text-foreground ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 transition-colors duration-200",
 error && "border-destructive focus-visible:ring-destructive/30",
 className
 )}
 {...props}
 />

 {(error || helperText) && (
 <p
 className={cn(
 "text-xs mt-1",
 error ? "text-destructive" : "text-foreground/60"
 )}
 >
 {error || helperText}
 </p>
 )}
 </div>
 )
 }
)
Textarea.displayName = "Textarea"

export { Textarea }
export default Textarea
