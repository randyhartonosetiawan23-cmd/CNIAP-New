"use client"

import * as React from "react"
import { motion } from "framer-motion"
import { Check } from "lucide-react"

import { cn } from "@/lib/utils"

interface CheckboxProps
    extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "size"> {
    label?: string
    description?: string
    size?: "sm" | "md" | "lg"
    onCheckedChange?: (checked: boolean) => void
}

const SIZE_CONFIG = {
    sm: { box: "w-4 h-4", icon: "w-2.5 h-2.5", text: "text-sm", gap: "gap-2" },
    md: { box: "w-5 h-5", icon: "w-3 h-3", text: "text-base", gap: "gap-2.5" },
    lg: { box: "w-6 h-6", icon: "w-4 h-4", text: "text-lg", gap: "gap-3" },
}

const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
    (
        { label, description, size = "md", className, disabled, checked, onChange, onCheckedChange, ...props },
        ref
    ) => {
        const config = SIZE_CONFIG[size]

        const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
            onChange?.(e)
            onCheckedChange?.(e.target.checked)
        }

        return (
            <label
                className={cn(
                    "inline-flex items-start cursor-pointer select-none",
                    config.gap,
                    disabled && "opacity-[0.5] cursor-not-allowed",
                    className
                )}
            >
                <div className="relative shrink-0">
                    <input
                        ref={ref}
                        type="checkbox"
                        className="sr-only peer"
                        checked={checked}
                        onChange={handleChange}
                        disabled={disabled}
                        {...props}
                    />
                    <motion.div
                        className={cn(
                            config.box,
                            "rounded border-2 transition-all duration-200",
                            "border-border bg-background",
                            "peer-checked:border-primary peer-checked:bg-primary",
                            "peer-focus-visible:ring-2 peer-focus-visible:ring-[rgba(6,182,212,0.5)]",
                            "flex items-center justify-center"
                        )}
                        whileTap={{ scale: 0.95 }}
                    >
                        <motion.div
                            initial={false}
                            animate={{
                                scale: checked ? 1 : 0,
                                opacity: checked ? 1 : 0,
                            }}
                            transition={{ duration: 0.15, ease: "easeOut" }}
                        >
                            <Check className={cn(config.icon, "text-white stroke-[3]")} />
                        </motion.div>
                    </motion.div>
                    {checked && (
                        <div className="absolute inset-0 rounded shadow-[0_0_8px_var(--color-accent-glow)] pointer-events-none" />
                    )}
                </div>

                {(label || description) && (
                    <div className="flex flex-col">
                        {label && (
                            <span className={cn(config.text, "font-medium text-foreground")}>
                                {label}
                            </span>
                        )}
                        {description && (
                            <span className="text-sm text-foreground/60">{description}</span>
                        )}
                    </div>
                )}
            </label>
        )
    }
)
Checkbox.displayName = "Checkbox"

export { Checkbox }
export default Checkbox
