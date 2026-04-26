"use client"

import * as React from "react"
import { motion } from "framer-motion"

import { cn } from "@/lib/utils"

interface SwitchProps {
    checked: boolean
    onCheckedChange: (checked: boolean) => void
    disabled?: boolean
    size?: "sm" | "md" | "lg"
    className?: string
}

/**
 * Switch Component.
 * Toggle switch for boolean states with spring animation.
 */
function Switch({
    checked,
    onCheckedChange,
    disabled = false,
    size = "md",
    className,
}: SwitchProps) {
    const sizes = {
        sm: { width: 32, height: 18, padding: 2 },
        md: { width: 44, height: 24, padding: 3 },
        lg: { width: 56, height: 30, padding: 4 },
    }

    const config = sizes[size]

    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            disabled={disabled}
            onClick={() => !disabled && onCheckedChange(!checked)}
            className={cn(
                "relative rounded-full transition-colors duration-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[rgba(6,182,212,0.5)]",
                checked
                    ? "bg-primary shadow-[0_0_10px_var(--color-accent-glow)]"
                    : "bg-surface-highlight hover:bg-surface-highlight/80",
                disabled && "opacity-[0.5] cursor-not-allowed",
                className
            )}
            style={{ width: config.width, height: config.height }}
        >
            <motion.div
                className="bg-white rounded-full shadow-sm"
                layout
                transition={{
                    type: "spring",
                    stiffness: 700,
                    damping: 30,
                }}
                animate={{
                    x: checked ? config.width - config.height : 0,
                }}
                style={{
                    width: config.height - config.padding * 2,
                    height: config.height - config.padding * 2,
                    margin: config.padding,
                }}
            />
        </button>
    )
}

export { Switch }
