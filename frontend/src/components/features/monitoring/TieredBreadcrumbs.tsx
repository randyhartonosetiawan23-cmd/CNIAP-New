// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Replace broad transition-all utilities with explicit interaction transitions.
// REASON  : Broad transitions animated unrelated layout properties and made dense enterprise screens feel imprecise.
// IMPACT  : Frontend transition styling only; state, layout logic, handlers, and data flows remain unchanged.
// REF     : UI-INTERACTION-CONSISTENCY-2026-09-17

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Route icon imports through the application icon registry.
// REASON  : Centralize Tabler icon usage behind the application icon registry.
// IMPACT  : Frontend icon source boundary only; component behavior remains unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17

"use client";

import React from "react";
import { ChevronRight, Globe, HardDrive, LayoutGrid, User, Home } from "@/lib/icons";
import { Link } from "react-router";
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
 <nav className={cn("flex items-center gap-1.5 px-3 py-1.5 bg-zinc-900/50 border border-zinc-800 rounded-full w-fit mb-6", className)}>
 <Link 
 to="/dashboard"
 className="p-1.5 rounded-full hover:bg-zinc-800 text-zinc-500 hover:text-zinc-100 transition-colors"
 >
 <Home size={14} />
 </Link>
 
 {tiers.map((tier, idx) => (
 <React.Fragment key={tier.id}>
 <ChevronRight size={10} className="text-zinc-800" />
 <motion.div
 initial={{ opacity: 0, x: -5 }}
 animate={{ opacity: 1, x: 0 }}
 transition={{ delay: idx * 0.1 }}
 >
 <Link
 to={tier.href}
 className={cn(
 "flex items-center gap-2 px-3 py-1 rounded-full text-[10px] font-bold tracking-tight transition-colors",
 currentTier === tier.id
 ? "bg-zinc-800 text-zinc-100 border border-zinc-700 shadow-sm"
 : "text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800/50"
 )}
 >
 <tier.icon size={10} className={currentTier === tier.id ? "text-zinc-100" : "opacity-40"} />
 {tier.label}
 </Link>
 </motion.div>
 </React.Fragment>
 ))}
 </nav>
 );
}
