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
                    collapsed ? "justify-center px-0 py-3 mx-0 rounded-none w-full" : "",

                    // Hover States
                    "hover:bg-surface-highlight/70 hover:text-primary",

                    // Active States
                    isExactActive && !hasChildren
                        ? "text-primary bg-[rgba(6,182,212,0.12)] shadow-[0_0_15px_rgba(34,211,238,0.1)] ring-1 ring-[rgba(6,182,212,0.25)]"
                        : "text-muted-foreground",


                    // Active Parent State
                    isActive && hasChildren && "text-slate-200"
                )}
                style={collapsed ? undefined : { marginLeft: depth > 0 ? `${depth * 12 + 8}px` : "8px" }}
            >
                {/* Active Indicator (Left Glow) */}
                {isExactActive && !hasChildren && !collapsed && (
                    <motion.div
                        layoutId="activeTab"
                        className="absolute left-0 top-1/2 -translate-y-1/2 h-6 w-1 bg-primary rounded-r-full shadow-[0_0_10px_rgba(34,211,238,0.8)]"
                    />
                )}

                <item.icon
                    className={cn(
                        "shrink-0 transition-colors duration-300",
                        collapsed ? "w-5 h-5" : "w-4 h-4",
                        isExactActive
                            ? "text-primary drop-shadow-[0_0_6px_rgba(34,211,238,0.6)]"
                            : "text-muted-foreground group-hover:text-primary"
                    )}
                />

                {/* Label (Hidden when collapsed) */}
                {!collapsed && (
                    <div className="flex-1 flex items-center justify-between overflow-hidden">
                        <span className={cn("truncate transition-colors", isActive ? "text-foreground" : "text-muted-foreground group-hover:text-foreground")}>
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
