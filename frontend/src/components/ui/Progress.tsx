// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Replace broad transition-all utilities with explicit interaction transitions.
// REASON  : Broad transitions animated unrelated layout properties and made dense enterprise screens feel imprecise.
// IMPACT  : Frontend transition styling only; state, layout logic, handlers, and data flows remain unchanged.
// REF     : UI-INTERACTION-CONSISTENCY-2026-09-17

"use client"

import * as React from "react"
import * as ProgressPrimitive from "@radix-ui/react-progress"

import { cn } from "@/lib/utils"

const Progress = React.forwardRef<
 React.ComponentRef<typeof ProgressPrimitive.Root>,
 React.ComponentPropsWithoutRef<typeof ProgressPrimitive.Root> & {
 indicatorClassName?: string
 }
>(({ className, value, indicatorClassName, ...props }, ref) => (
 <ProgressPrimitive.Root
 ref={ref}
 className={cn(
 "relative h-2 w-full overflow-hidden rounded-full bg-secondary",
 className
 )}
 {...props}
 >
 <ProgressPrimitive.Indicator
 className={cn(
  "h-full w-full flex-1 bg-primary transition-transform",
 indicatorClassName
 )}
 style={{ transform: `translateX(-${100 - (value || 0)}%)` }}
 />
 </ProgressPrimitive.Root>
))
Progress.displayName = ProgressPrimitive.Root.displayName

interface CircularProgressProps extends React.HTMLAttributes<HTMLDivElement> {
 value?: number
 size?: "sm" | "md" | "lg"
 showValue?: boolean
}

const sizeMap = {
 sm: { size: 40, stroke: 4 },
 md: { size: 60, stroke: 6 },
 lg: { size: 80, stroke: 8 },
}

function CircularProgress({
 value = 0,
 size = "md",
 showValue = true,
 className,
 ...props
}: CircularProgressProps) {
 const { size: svgSize, stroke } = sizeMap[size]
 const radius = (svgSize - stroke) / 2
 const circumference = radius * 2 * Math.PI
 const offset = circumference - (value / 100) * circumference

 return (
 <div
 className={cn("relative inline-flex items-center justify-center", className)}
 {...props}
 >
 <svg
 width={svgSize}
 height={svgSize}
 className="-rotate-90"
 >
 <circle
 cx={svgSize / 2}
 cy={svgSize / 2}
 r={radius}
 fill="none"
 stroke="currentColor"
 strokeWidth={stroke}
 className="text-secondary"
 />
 <circle
 cx={svgSize / 2}
 cy={svgSize / 2}
 r={radius}
 fill="none"
 stroke="currentColor"
 strokeWidth={stroke}
 strokeDasharray={circumference}
 strokeDashoffset={offset}
 strokeLinecap="round"
  className="text-primary transition-[stroke-dashoffset] duration-300"
 />
 </svg>
 {showValue && (
 <span className="absolute text-xs font-medium">
 {Math.round(value)}%
 </span>
 )}
 </div>
 )
}

export { Progress, CircularProgress }
