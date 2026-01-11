"use client";

import { cn } from "@/lib/utils"; // Assuming you have a cn utility, or use clsx/tailwind-merge directly
import { motion } from "framer-motion";

interface HexStatProps {
    label: string;
    value: string | number;
    subValue?: string;
    status: "ok" | "warning" | "critical" | "neutral";
    className?: string;
}

export const HexStat = ({ label, value, subValue, status, className }: HexStatProps) => {
    const statusColors = {
        ok: "from-emerald-500 to-green-600 shadow-emerald-500/20",
        warning: "from-amber-500 to-orange-600 shadow-amber-500/20",
        critical: "from-red-600 to-rose-700 shadow-red-500/20",
        neutral: "from-slate-700 to-slate-800 shadow-slate-500/10",
    };

    const statusBorder = {
        ok: "border-emerald-400/30",
        warning: "border-amber-400/30",
        critical: "border-red-400/30",
        neutral: "border-slate-500/30",
    };

    return (
        <div className={cn("relative group", className)}>
            <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                whileHover={{ scale: 1.05 }}
                className={cn(
                    "relative overflow-hidden rounded-2xl p-4 border bg-gradient-to-br shadow-xl backdrop-blur-sm transition-all duration-300",
                    statusColors[status],
                    statusBorder[status]
                )}
            >
                {/* Hexagon Pattern Overlay */}
                <div className="absolute inset-0 opacity-10" style={{
                    backgroundImage: `url("data:image/svg+xml,%3Csvg width='20' height='20' viewBox='0 0 20 20' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M10 0L20 5V15L10 20L0 15V5L10 0Z' fill='%23ffffff' /%3E%3C/svg%3E")`,
                    backgroundSize: '20px 20px'
                }} />

                {/* Content */}
                <div className="relative z-10 flex flex-col items-center justify-center text-center h-full min-h-[100px]">
                    <h3 className="text-white/80 text-xs uppercase tracking-wider font-semibold mb-1">{label}</h3>
                    <div className="text-3xl font-bold text-white tracking-tight drop-shadow-md">
                        {value}
                    </div>
                    {subValue && (
                        <div className="mt-2 inline-flex items-center px-2 py-0.5 rounded-full bg-black/20 text-[10px] text-white/90 font-medium">
                            {subValue}
                        </div>
                    )}
                </div>

                {/* Glow Effect */}
                <div className="absolute -inset-1 bg-white/20 blur-xl opacity-0 group-hover:opacity-30 transition-opacity duration-500" />
            </motion.div>
        </div>
    );
};
