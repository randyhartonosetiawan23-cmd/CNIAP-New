"use client"

import * as React from "react"
import { motion } from "framer-motion"
import { Check } from "lucide-react"

import { cn } from "@/lib/utils"

// [2026-05-18] engineer@sistem.id
// CHANGE  : Added boxClassName and checkClassName to custom Checkbox component for advanced granular styling.
// REASON  : Allow overrides of default bright blue checked state with theme-compliant dark/zinc elements.
// IMPACT  : Checkbox system-wide custom styling capabilities.
// REF     : NOC-OPERATIONAL-REDSIGN

interface CheckboxProps
    extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "size"> {
    label?: string
    description?: string
    size?: "sm" | "md" | "lg"
    onCheckedChange?: (checked: boolean) => void
    boxClassName?: string
    checkClassName?: string
}

const SIZE_CONFIG = {
    sm: { box: "w-4 h-4", icon: "w-2.5 h-2.5", text: "text-sm", gap: "gap-2" },
    md: { box: "w-5 h-5", icon: "w-3 h-3", text: "text-base", gap: "gap-2.5" },
    lg: { box: "w-6 h-6", icon: "w-4 h-4", text: "text-lg", gap: "gap-3" },
}

// [2026-05-20] randyhartonosetiawan23@mhs.politala.ac.id
// CHANGE  : Normalized checked prop using checked ?? false to guarantee controlled input state.
// REASON  : Prevent React "component changing an uncontrolled input to be controlled" warnings when state is loaded asynchronously.
// IMPACT  : Checkbox UI component stability.
// REF     : none
const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
    (
        { label, description, size = "md", className, disabled, checked, onChange, onCheckedChange, boxClassName, checkClassName, ...props },
        ref
    ) => {
        const config = SIZE_CONFIG[size]
        const isChecked = checked ?? false

        const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
            onChange?.(e)
            onCheckedChange?.(e.target.checked)
        }

        return (
            <label
                className={cn(
                    "inline-flex items-start cursor-pointer select-none",
                    config.gap,
                    disabled && "opacity-50 cursor-not-allowed",
                    className
                )}
            >
                <div className="relative shrink-0">
                    <input
                        ref={ref}
                        type="checkbox"
                        className="sr-only peer"
                        checked={isChecked}
                        onChange={handleChange}
                        disabled={disabled}
                        {...props}
                    />
                    <motion.div
                        className={cn(
                            config.box,
                            "rounded-none border-2 transition-all duration-200",
                            "border-border bg-background",
                            "peer-checked:border-primary peer-checked:bg-primary",
                            "peer-focus-visible:ring-2 peer-focus-visible:ring-primary/50",
                            "flex items-center justify-center",
                            boxClassName
                        )}
                        whileTap={{ scale: 0.95 }}
                    >
                        <motion.div
                            initial={false}
                            animate={{
                                scale: isChecked ? 1 : 0,
                                opacity: isChecked ? 1 : 0,
                            }}
                            transition={{ duration: 0.15, ease: "easeOut" }}
                        >
                            <Check className={cn(config.icon, "text-white stroke-[3]", checkClassName)} />
                        </motion.div>
                    </motion.div>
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
