"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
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

const normalizePath = (p: string) => p.replace(/\/+$/, "") || "/";

function pathMatchesNav(navPath: string, pathname: string, searchParams: ReturnType<typeof useSearchParams>): boolean {
    const [rawBase, query] = navPath.split("?");
    const base = normalizePath(rawBase);
    const normalizedPathname = normalizePath(pathname);
    
    // Exact match for root-level modules to avoid highlighting parent on all children
    if (base === "/radius" || base === "/dashboard" || base === "/hotspot") {
        if (normalizedPathname !== base) return false;
    } else {
        // Hierarchical match for other paths
        if (normalizedPathname !== base && !normalizedPathname.startsWith(`${base}/`)) return false;
    }

    if (!query) return true;
    const expected = new URLSearchParams(query);
    for (const [k, v] of expected.entries()) {
        if (searchParams.get(k) !== v) return false;
    }
    return true;
}

export function SidebarItem({ item, collapsed = false, depth = 0 }: SidebarItemProps) {
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const { toggleSidebar, isMobile } = useLayout();
    const [isOpen, setIsOpen] = useState(false);
    const [prevPath, setPrevPath] = useState(pathname);

    const isActive =
        pathMatchesNav(item.path, pathname, searchParams) ||
        (item.children && item.children.some((child) => pathMatchesNav(child.path, pathname, searchParams)));
    const isExactActive = pathMatchesNav(item.path, pathname, searchParams);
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
                    "group flex items-center gap-3 px-3 py-2.5 text-[13px] font-semibold transition-all duration-300 relative rounded-xl mx-2",

                    // Layout adjustments for depth and collapse
                    collapsed ? "justify-center px-0 py-3 mx-0 rounded-none w-full" : "",

                    // Active States
                    isExactActive && !hasChildren
                        ? "text-white bg-primary/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] ring-1 ring-primary/30 backdrop-blur-md"
                        : "text-slate-400 hover:bg-white/[0.06] hover:text-slate-200",

                    // Active Parent State
                    isActive && hasChildren && "text-slate-200"
                )}
                style={collapsed ? undefined : { marginLeft: depth > 0 ? `${depth * 12 + 8}px` : "8px" }}
            >
                {/* Active Indicator (Left Line) */}
                {isExactActive && !hasChildren && !collapsed && (
                    <motion.div
                        layoutId="activeTab"
                        className="absolute left-[-1px] top-[15%] h-[70%] w-[2px] bg-primary rounded-full shadow-[0_0_12px_rgba(34,211,238,0.8)]"
                    />
                )}

                <item.icon
                    className={cn(
                        "shrink-0 transition-colors duration-300",
                        collapsed ? "w-5 h-5" : "w-[18px] h-[18px]",
                        isExactActive
                            ? "text-primary drop-shadow-[0_0_10px_rgba(34,211,238,0.8)]"
                            : "text-slate-500 group-hover:text-primary/80"
                    )}
                />

                {/* Label (Hidden when collapsed) */}
                {!collapsed && (
                    <div className="flex-1 flex items-center justify-between overflow-hidden">
                        <span className={cn("truncate transition-colors", isActive ? "text-white font-bold tracking-tight drop-shadow-sm" : "text-slate-400 group-hover:text-slate-200")}>
                            {item.name}
                        </span>
                        {hasChildren && (
                            <ChevronDown
                                size={14}
                                className={cn(
                                    "transition-transform duration-200",
                                    isOpen && "rotate-180 text-primary"
                                )}
                                style={{ opacity: 0.5 }}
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
                        <div className="mt-1 mb-1 space-y-0.5 border-l border-border/70 ml-6 pl-1">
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
