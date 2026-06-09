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
            whileHover={{ y: -4, transition: { duration: 0.2 } }}
            className={cn(
                colSpanClass,
                rowSpanClass,
                "flex flex-col h-full group",
                className
            )}
        >
            <Card className={cn(
                "flex-1 flex flex-col relative overflow-hidden backdrop-blur-2xl rounded-[24px] border border-white/5",
                "transition-all duration-300 hover:shadow-2xl hover:shadow-primary/10 hover:border-primary/20",
                className
            )}>
                <div className="absolute inset-0 bg-linear-to-br from-primary/5 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />

                {(title || headerAction) && (
                    <CardHeader className={cn("flex flex-row justify-between items-start z-10 relative space-y-0", !noPadding && "p-6 pb-2")}>
                        {title && (
                            <div className="space-y-1">
                                <CardTitle className="font-semibold text-lg text-foreground tracking-tight flex items-center gap-2">
                                    {Icon && <Icon className="w-5 h-5 text-primary drop-shadow-[0_0_8px_rgba(var(--primary),0.5)]" />}
                                    {title}
                                </CardTitle>
                                {subtitle && <CardDescription className="text-xs text-foreground-muted mt-0.5">{subtitle}</CardDescription>}
                            </div>
                        )}
                        {headerAction}
                    </CardHeader>
                )}

                <CardContent className={cn("relative z-10 flex-1 w-full p-0", !noPadding && "px-6 pb-6 pt-2")}>
                    {children}
                </CardContent>
            </Card>
        </motion.div>
    );
};
