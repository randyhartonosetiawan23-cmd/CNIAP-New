"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useLayout } from "@/context/LayoutContext";
import { cn } from "@/lib/utils";
import type { NavItem } from "@/config/navigation";
import { motion, AnimatePresence } from "framer-motion";

interface SidebarItemProps {
    item: NavItem;
    collapsed?: boolean;
    depth?: number;
}

export function SidebarItem({ item, collapsed = false, depth = 0 }: SidebarItemProps) {
    const pathname = usePathname();
    const { toggleSidebar, isMobile } = useLayout();
    const [isOpen, setIsOpen] = useState(false);
    const [prevPath, setPrevPath] = useState(pathname);

    const isActive = pathname === item.path || (item.children && item.children.some(child => pathname === child.path));
    const isExactActive = pathname === item.path;
    const hasChildren = item.children && item.children.length > 0;

    // Auto-open if child is active and path has changed
    if (pathname !== prevPath) {
        setPrevPath(pathname);
        if (isActive && hasChildren) {
            setIsOpen(true);
        }
    }

    const handleClick = (e: React.MouseEvent) => {
        if (hasChildren) {
            e.preventDefault();
            if (collapsed && !isMobile) {
                toggleSidebar();
                setIsOpen(true);
            } else {
                setIsOpen(!isOpen);
            }
        } else {
            if (isMobile) toggleSidebar();
        }
    };

    return (
        <div className="select-none relative">
            <Link
                href={hasChildren ? "#" : item.path}
                onClick={handleClick}
                target={item.isExternal ? "_blank" : undefined}
                rel={item.isExternal ? "noopener noreferrer" : undefined}
                title={collapsed ? item.name : ""}
                aria-expanded={hasChildren ? isOpen : undefined}
                role={hasChildren ? "button" : undefined}
                className={cn(
                    "group flex items-center gap-3 px-3 py-2.5 text-sm font-medium transition-all duration-200 relative rounded-lg mx-2",

                    // Layout adjustments for depth and collapse
                    collapsed ? "justify-center px-0 py-3 mx-0 rounded-none w-full" : `ml-${depth > 0 ? depth * 4 + 2 : 2}`,

                    // Hover States
                    "hover:bg-cyan-500/10 hover:text-cyan-400",

                    // Active States
                    isExactActive && !hasChildren
                        ? "text-cyan-400 bg-cyan-950/30 shadow-[0_0_15px_rgba(34,211,238,0.1)] ring-1 ring-cyan-500/20"
                        : "text-slate-400",


                    // Active Parent State
                    isActive && hasChildren && "text-slate-200"
                )}
            >
                {/* Active Indicator (Left Glow) */}
                {isExactActive && !hasChildren && !collapsed && (
                    <motion.div
                        layoutId="activeTab"
                        className="absolute left-0 top-1/2 -translate-y-1/2 h-6 w-1 bg-cyan-400 rounded-r-full shadow-[0_0_10px_#22d3ee]"
                    />
                )}

                <item.icon
                    className={cn(
                        "shrink-0 transition-colors duration-300",
                        collapsed ? "w-5 h-5" : "w-4 h-4",
                        isExactActive
                            ? "text-cyan-400 drop-shadow-[0_0_6px_rgba(34,211,238,0.6)]"
                            : "text-slate-500 group-hover:text-cyan-400"
                    )}
                />

                {/* Label (Hidden when collapsed) */}
                {!collapsed && (
                    <div className="flex-1 flex items-center justify-between overflow-hidden">
                        <span className={cn("truncate transition-colors", isActive ? "text-slate-200" : "text-slate-400 group-hover:text-slate-200")}>
                            {item.name}
                        </span>
                        {hasChildren && (
                            <ChevronDown
                                size={14}
                                className={cn(
                                    "transition-transform duration-200 opacity-50 group-hover:opacity-100",
                                    isOpen && "rotate-180 text-cyan-400"
                                )}
                            />
                        )}
                    </div>
                )}
            </Link>

            {/* Submenu with Smooth Animation */}
            <AnimatePresence>
                {hasChildren && isOpen && !collapsed && (
                    <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.2, ease: "easeInOut" }}
                        className="overflow-hidden"
                    >
                        <div className="mt-1 mb-1 space-y-0.5 border-l border-white/5 ml-6 pl-1">
                            {item.children?.map((child) => (
                                <SidebarItem
                                    key={child.path}
                                    item={child}
                                    depth={depth + 1}
                                />
                            ))}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

export type { NavItem };
