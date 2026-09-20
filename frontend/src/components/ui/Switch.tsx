// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Allow shared switches to expose an accessible name through standard ARIA attributes.
// REASON  : Settings and other compact controls cannot always provide a native label wrapper.
// IMPACT  : Shared switch accessibility API only; toggle behavior and visual states are unchanged.
// REF     : UI-CONSISTENCY-AUDIT-2026-09-20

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
 "aria-label"?: string
 "aria-labelledby"?: string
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
 "aria-label": ariaLabel,
 "aria-labelledby": ariaLabelledBy,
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
 aria-label={ariaLabel}
 aria-labelledby={ariaLabelledBy}
 disabled={disabled}
 onClick={() => !disabled && onCheckedChange(!checked)}
 className={cn(
 "relative rounded-full transition-colors duration-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/50",
 checked
 ? "bg-primary shadow-glow-accent"
 : "bg-surface-highlight hover:bg-surface-highlight/80",
 disabled && "opacity-50 cursor-not-allowed",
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
