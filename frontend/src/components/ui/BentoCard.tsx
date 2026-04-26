import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

interface BentoCardProps {
    children: ReactNode;
    className?: string;
    colSpan?: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12; // Grid column span
    rowSpan?: number; // Grid row span
    title?: string;
    subtitle?: string;
    icon?: React.ComponentType<{ className?: string }>;
    headerAction?: ReactNode;
    noPadding?: boolean;
}

import { motion } from "framer-motion";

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
    // Map colSpan number to tailwind class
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
            whileHover={{ y: -4, transition: { duration: 0.2 } }}
            className={cn(
                "glass-card backdrop-blur-2xl rounded-[24px] flex flex-col relative overflow-hidden group border border-[rgba(255,255,255,0.05)]",
                "transition-colors duration-300 hover:shadow-2xl hover:shadow-[rgba(79,70,229,0.1)] hover:border-[rgba(79,70,229,0.2)]",
                colSpanClass,
                rowSpanClass,
                className
            )}
        >
            {/* Spotlight Effect Gradient */}
            <div className="absolute inset-0 bg-linear-to-br from-[rgba(79,70,229,0.05)] via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />

            {(title || headerAction) && (
                <div className={cn("flex justify-between items-start mb-4 z-10 relative", !noPadding && "p-6 pb-0")}>
                    {title && (
                        <div>
                            <h3 className="font-semibold text-lg text-foreground tracking-tight flex items-center gap-2">
                                {Icon && <Icon className="w-5 h-5 text-indigo-400 drop-shadow-[0_0_8px_rgba(129,140,248,0.5)]" />}
                                {title}
                            </h3>
                            {subtitle && <p className="text-xs text-foreground-muted mt-0.5">{subtitle}</p>}
                        </div>
                    )}
                    {headerAction}
                </div>
            )}

            <div className={cn("relative z-10 flex-1 h-full w-full", !noPadding && "pr-2 pb-2 pl-2")}>
                <div className={cn("h-full w-full", !noPadding && "p-4")}>
                    {children}
                </div>
            </div>
        </motion.div>
    );
};
