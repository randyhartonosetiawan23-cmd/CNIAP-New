// ============================================================
// CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Replace motion-based checkbox internals with stable CSS opacity transitions.
// REASON      : Happy DOM reported unhandled AbortError rejections when Framer Motion cancelled checkbox animations during test cleanup, and controls must not resize during interaction.
// RISK        : Checkbox checkmark animation implementation changes without changing input semantics.
// MITIGATION  : Revert this file; controlled-selection and accessibility tests cover the component contract.
// TESTING     : Focused Vitest, frontend type-check, and lint still required.
// APPROVAL    : Pending repository review.
// REF         : RADIUS-SESSION-UI-A11Y-2026-09-19
// ============================================================

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Route icon imports through the application icon registry.
// REASON  : Centralize Tabler icon usage behind the application icon registry.
// IMPACT  : Frontend icon source boundary only; component behavior remains unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Remove press scaling from the checkbox control.
// REASON  : Form controls need stable geometry and rely on checked/focus states for feedback.
// IMPACT  : Checkbox presentation only; checked state and input behavior remain unchanged.
// REF     : UI-INTERACTION-STABILITY-2026-09-17

"use client"

import * as React from "react"
import { Check } from "@/lib/icons"

import { cn } from "@/lib/utils"

// [2026-05-18] engineer@sistem.id
// CHANGE : Added boxClassName and checkClassName to custom Checkbox component for advanced granular styling.
// REASON : Allow overrides of default bright blue checked state with theme-compliant dark/zinc elements.
// IMPACT : Checkbox system-wide custom styling capabilities.
// REF : NOC-OPERATIONAL-REDSIGN

interface CheckboxProps
 extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "size"> {
 label?: string
 description?: string
 size?: "sm" | "md" | "lg"
 onCheckedChange?: (checked: boolean) => void
 boxClassName?: string
  checkClassName?: string
  indeterminate?: boolean
}

const SIZE_CONFIG = {
 sm: { box: "w-4 h-4", icon: "w-2.5 h-2.5", text: "text-sm", gap: "gap-2" },
 md: { box: "w-5 h-5", icon: "w-3 h-3", text: "text-base", gap: "gap-2.5" },
 lg: { box: "w-6 h-6", icon: "w-4 h-4", text: "text-lg", gap: "gap-3" },
}

// [2026-05-20] randyhartonosetiawan23@mhs.politala.ac.id
// CHANGE : Normalized checked prop using checked ?? false to guarantee controlled input state.
// REASON : Prevent React "component changing an uncontrolled input to be controlled" warnings when state is loaded asynchronously.
// IMPACT : Checkbox UI component stability.
// REF : none
const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
 (
 { label, description, size = "md", className, disabled, checked, onChange, onCheckedChange, boxClassName, checkClassName, indeterminate = false, ...props },
 ref
 ) => {
 const config = SIZE_CONFIG[size]
 const isChecked = checked ?? false
 const inputRef = React.useRef<HTMLInputElement | null>(null)
 React.useEffect(() => { if (inputRef.current) inputRef.current.indeterminate = indeterminate }, [indeterminate])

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
 ref={element => { inputRef.current = element; if (typeof ref === 'function') ref(element); else if (ref) ref.current = element }}
 type="checkbox"
 className="sr-only peer"
 checked={isChecked}
 onChange={handleChange}
 disabled={disabled}
 aria-checked={indeterminate ? 'mixed' : undefined}
 {...props}
 />
  <div
 className={cn(
 config.box,
  "rounded-none border-2 transition-colors duration-200",
 "border-border bg-background",
 "peer-checked:border-primary peer-checked:bg-primary",
 "peer-focus-visible:ring-2 peer-focus-visible:ring-primary/50",
 "flex items-center justify-center",
 boxClassName
 )}
  >
  <div className={cn(
  "transition-opacity duration-150",
  isChecked || indeterminate ? 'opacity-100' : 'opacity-0',
  )}>
  {indeterminate ? <span aria-hidden="true" className={cn('h-0.5 w-2 bg-current text-white', checkClassName)} /> : <Check className={cn(config.icon, "text-white stroke-[3]", checkClassName)} />}
  </div>
  </div>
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
