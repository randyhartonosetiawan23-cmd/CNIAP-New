// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Normalize BentoCard geometry, surface, and hover behavior.
// REASON  : Showcase and settings cards used blur, oversized radius, heavy elevation, and hover lift.
// IMPACT  : Shared BentoCard presentation only; grid spans and child content contracts remain unchanged.
// REF     : UI-CONSISTENCY-AUDIT-2026-09-17

import { cn } from "@/lib/utils";
import type { ReactNode } from "react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/Card";
import { motion } from "framer-motion";

interface BentoCardProps {
 children: ReactNode;
 className?: string;
 colSpan?: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;
 rowSpan?: number;
 title?: string;
 subtitle?: string;
 icon?: React.ComponentType<{ className?: string }>;
 headerAction?: ReactNode;
 noPadding?: boolean;
}

export const BentoCard = ({
 children,
 className,
 colSpan = 3,
 rowSpan = 1,
 title,
 subtitle,
 icon: Icon,
 headerAction,
 noPadding = false
}: BentoCardProps) => {
 const colSpanClass = {
 1: 'lg:col-span-1', 2: 'lg:col-span-2', 3: 'lg:col-span-3', 4: 'lg:col-span-4',
 5: 'lg:col-span-5', 6: 'lg:col-span-6', 7: 'lg:col-span-7', 8: 'lg:col-span-8',
 9: 'lg:col-span-9', 10: 'lg:col-span-10', 11: 'lg:col-span-11', 12: 'lg:col-span-12',
 }[colSpan];

 const rowSpanClass = `lg:row-span-${rowSpan}`;

 return (
 <motion.div
 initial={{ opacity: 0, y: 20 }}
 whileInView={{ opacity: 1, y: 0 }}
 viewport={{ once: true, margin: "-50px" }}
 transition={{ duration: 0.4, ease: "easeOut" }}
 className={cn(
 colSpanClass,
 rowSpanClass,
 "flex flex-col h-full group",
 className
 )}
 >
 <Card data-testid="bento-card" className={cn(
 "flex-1 flex flex-col relative overflow-hidden rounded-none border border-border bg-surface-1",
 "transition-colors duration-200 hover:border-border-strong hover:bg-surface-highlight",
 className
 )}>
 <div className="absolute inset-x-0 top-0 h-px bg-border pointer-events-none" />

 {(title || headerAction) && (
 <CardHeader className={cn("flex flex-row justify-between items-start z-10 relative space-y-0", !noPadding ? "p-5 pb-2" : "p-0")}>
 {title && (
 <div className="space-y-1">
 <CardTitle className="font-semibold text-sm text-foreground tracking-tight flex items-center gap-2">
 {Icon && <Icon className="w-4 h-4 text-primary" />}
 {title}
 </CardTitle>
 {subtitle && <CardDescription className="text-xs text-foreground-muted mt-0.5">{subtitle}</CardDescription>}
 </div>
 )}
 {headerAction}
 </CardHeader>
 )}

 <CardContent className={cn("relative z-10 flex-1 w-full p-0", !noPadding ? "px-5 pb-5 pt-2" : "p-0")}>
 {children}
 </CardContent>
 </Card>
 </motion.div>
 );
};
