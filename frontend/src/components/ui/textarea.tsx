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
                        className="text-xs font-semibold text-foreground/70 uppercase tracking-wider block"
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
                        "flex min-h-[80px] w-full rounded-xl border border-input bg-background/50 px-4 py-3 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 glass transition-all duration-200",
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
