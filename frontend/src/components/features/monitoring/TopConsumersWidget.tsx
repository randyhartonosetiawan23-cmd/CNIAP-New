"use client";

import React, { useState } from "react";
import { Card } from "@/components/ui/Card";
import { useTopConsumers } from "@/hooks/useRadiusData";
import { 
    Users, 
    HardDrive, 
    LayoutGrid, 
    ArrowUpRight,
    TrendingUp,
    TrendingDown,
    Activity
} from "lucide-react";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import { WidgetStates } from "@/components/widgets/states/WidgetStates";

export type TopConsumersCategory = "user" | "nas" | "group";

interface TopConsumersWidgetProps {
    category?: TopConsumersCategory;
    onCategoryChange?: (category: TopConsumersCategory) => void;
}

function formatBytes(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

export function TopConsumersWidget({ category, onCategoryChange }: TopConsumersWidgetProps) {
    const router = useRouter();
    const [internalCategory, setInternalCategory] = useState<TopConsumersCategory>("user");
    const activeCategory = category ?? internalCategory;
    const { data, isLoading } = useTopConsumers({ category: activeCategory, limit: 5 });

    const categories = [
        { id: "user", label: "Users", icon: Users },
        { id: "nas", label: "NAS", icon: HardDrive },
        { id: "group", label: "Groups", icon: LayoutGrid },
    ] as const;

    const handleRowClick = (identity: string) => {
        if (activeCategory === "user") router.push(`/radius/users/${encodeURIComponent(identity)}`);
        if (activeCategory === "nas") router.push(`/radius/nas/${encodeURIComponent(identity)}`);
        if (activeCategory === "group") router.push(`/radius/profiles/${encodeURIComponent(identity)}`);
    };

    const setCategory = (nextCategory: TopConsumersCategory) => {
        onCategoryChange?.(nextCategory);
        if (category === undefined) {
            setInternalCategory(nextCategory);
        }
    };

    return (
        <Card className="flex flex-col h-full bg-surface-subtle/20 backdrop-blur-xl border-white/[0.03] overflow-hidden relative group">
            <div className="absolute top-0 right-0 w-64 h-64 bg-secondary/5 blur-[100px] rounded-full pointer-events-none group-hover:bg-secondary/10 transition-colors duration-700" />
            
            <div className="p-6 flex flex-row items-center justify-between relative z-10">
                <div>
                    <h3 className="text-sm font-black uppercase tracking-widest text-secondary/80 mb-1">Top Consumers</h3>
                    <p className="text-[10px] font-bold text-muted-foreground/60">Identify bandwidth-intensive entities</p>
                </div>
                <div className="flex bg-black/20 p-1 rounded-xl border border-white/5 shadow-inner">
                    {categories.map((cat) => (
                        <button
                            key={cat.id}
                            onClick={() => setCategory(cat.id)}
                            className={cn(
                                "px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all relative overflow-hidden",
                                activeCategory === cat.id 
                                    ? "text-primary-foreground" 
                                    : "text-muted-foreground hover:text-foreground"
                            )}
                        >
                            {activeCategory === cat.id && (
                                <motion.div 
                                    layoutId="top-consumers-cat"
                                    className="absolute inset-0 bg-secondary shadow-lg shadow-secondary/20 z-0"
                                    transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                                />
                            )}
                            <span className="relative z-10 flex items-center gap-1.5">
                                <cat.icon size={10} />
                                {cat.label}
                            </span>
                        </button>
                    ))}
                </div>
            </div>

            <div className="px-6 pb-6 pt-0 flex-1 relative z-10">
                <AnimatePresence mode="wait">
                    {isLoading ? (
                        <motion.div 
                            key="loading"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="space-y-4 pt-4"
                        >
                            {[1, 2, 3, 4, 5].map((i) => (
                                <div key={i} className="h-14 bg-white/[0.03] rounded-xl animate-pulse flex items-center px-4 gap-4">
                                    <div className="w-8 h-8 rounded-lg bg-white/5" />
                                    <div className="flex-1 space-y-2">
                                        <div className="h-3 w-1/3 bg-white/5 rounded" />
                                        <div className="h-2 w-1/2 bg-white/5 rounded" />
                                    </div>
                                </div>
                            ))}
                        </motion.div>
                    ) : data && data.length > 0 ? (
                        <motion.div 
                            key="content"
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="space-y-3 pt-2"
                        >
                            {data.map((item, idx) => (
                                <motion.div 
                                    key={item.identity}
                                    initial={{ opacity: 0, x: -10 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    transition={{ delay: idx * 0.05 }}
                                    onClick={() => handleRowClick(item.identity)}
                                    className="group/row flex items-center gap-4 p-3 rounded-2xl bg-white/[0.02] border border-white/[0.03] hover:bg-white/[0.05] hover:border-white/10 transition-all cursor-pointer"
                                >
                                    <div className="w-10 h-10 rounded-xl bg-black/20 flex items-center justify-center border border-white/5 group-hover/row:border-secondary/30 transition-colors">
                                        {activeCategory === "user" ? (
                                            <Users size={18} className="text-secondary/40 group-hover/row:text-secondary transition-colors" />
                                        ) : activeCategory === "nas" ? (
                                            <HardDrive size={18} className="text-secondary/40 group-hover/row:text-secondary transition-colors" />
                                        ) : (
                                            <LayoutGrid size={18} className="text-secondary/40 group-hover/row:text-secondary transition-colors" />
                                        )}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <p className="text-xs font-black tracking-tight truncate group-hover/row:text-secondary transition-colors">{item.identity}</p>
                                        <div className="flex items-center gap-3 mt-0.5">
                                            <div className="flex items-center gap-1 text-[9px] font-bold text-muted-foreground/60">
                                                <Activity size={8} />
                                                {item.sessions} sessions
                                            </div>
                                            <div className="w-1 h-1 rounded-full bg-white/10" />
                                            <div className="text-[9px] font-bold text-secondary/40">Active Policy</div>
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-sm font-black tracking-tighter text-foreground">{item.total_mib} <span className="text-[10px] text-muted-foreground">MiB</span></p>
                                        <div className="flex items-center justify-end gap-1 text-[9px] font-bold text-emerald-500/60 mt-0.5">
                                            <TrendingUp size={8} />
                                            +12%
                                        </div>
                                    </div>
                                </motion.div>
                            ))}
                        </motion.div>
                    ) : (
                        <div className="h-64 flex items-center justify-center">
                            <WidgetStates.Empty title="No data" message="No consumption data available." />
                        </div>
                    )}
                </AnimatePresence>
            </div>
        </Card>
    );
}
