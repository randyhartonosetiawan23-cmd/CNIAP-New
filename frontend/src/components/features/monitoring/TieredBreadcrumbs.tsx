"use client";

import React from "react";
import { ChevronRight, Globe, HardDrive, LayoutGrid, User, Home } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";

export type TierLevel = "global" | "nas" | "group" | "user";

interface TieredBreadcrumbsProps {
    currentTier: TierLevel;
    nasId?: string;
    nasName?: string;
    groupName?: string;
    userName?: string;
    className?: string;
}

export function TieredBreadcrumbs({
    currentTier,
    nasId,
    nasName,
    groupName,
    userName,
    className
}: TieredBreadcrumbsProps) {
    
    const tiers = [
        { id: "global", label: "Global", href: "/radius", icon: Globe },
        ...(nasId ? [{ id: "nas", label: nasName || nasId, href: `/radius/nas/${nasId}`, icon: HardDrive }] : []),
        ...(groupName ? [{ id: "group", label: groupName, href: `/radius/profiles/${groupName}`, icon: LayoutGrid }] : []),
        ...(userName ? [{ id: "user", label: userName, href: `/radius/users/${userName}`, icon: User }] : []),
    ];

    return (
        <nav className={cn("flex items-center gap-1.5 px-4 py-2 bg-surface-subtle/10 backdrop-blur-md border border-white/[0.05] rounded-full w-fit mb-6", className)}>
            <Link 
                href="/dashboard"
                className="p-1.5 rounded-full hover:bg-white/5 text-muted-foreground hover:text-primary transition-all"
            >
                <Home size={14} />
            </Link>
            
            {tiers.map((tier, idx) => (
                <React.Fragment key={tier.id}>
                    <ChevronRight size={12} className="text-muted-foreground/30" />
                    <motion.div
                        initial={{ opacity: 0, x: -5 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: idx * 0.1 }}
                    >
                        <Link
                            href={tier.href}
                            className={cn(
                                "flex items-center gap-2 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest transition-all",
                                currentTier === tier.id
                                    ? "bg-primary/10 text-primary border border-primary/20 shadow-glow-sm"
                                    : "text-muted-foreground/60 hover:text-foreground hover:bg-white/5"
                            )}
                        >
                            <tier.icon size={10} className={currentTier === tier.id ? "text-primary" : "opacity-40"} />
                            {tier.label}
                        </Link>
                    </motion.div>
                </React.Fragment>
            ))}
        </nav>
    );
}
