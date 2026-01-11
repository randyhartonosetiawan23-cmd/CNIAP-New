"use client";

import { ChevronDown, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useLayout } from "@/context/LayoutContext";
import { AnimatePresence, motion } from "framer-motion";

export interface NavItem {
    name: string;
    icon: LucideIcon;
    path: string;
    allowedRoles: string[];
    featureFlag?: string;
    children?: NavItem[];
}

interface SidebarItemProps {
    item: NavItem;
    isSidebarCollapsed: boolean;
    isMobile: boolean;
    toggleSidebar?: () => void;
    depth?: number;
}

export function SidebarItem({ item, isSidebarCollapsed, isMobile, toggleSidebar, depth = 0 }: SidebarItemProps) {
    const pathname = usePathname();
    const [isOpen, setIsOpen] = useState(false);
    const { toggleSidebar: contextToggle } = useLayout();

    const isActive = pathname === item.path || (item.children && item.children.some(child => pathname === child.path));
    const isExactActive = pathname === item.path;
    const hasChildren = item.children && item.children.length > 0;

    const handleClick = (e: React.MouseEvent) => {
        if (hasChildren) {
            e.preventDefault();
            if (isSidebarCollapsed && !isMobile) {
                // If collapsed desktop, expand sidebar first
                contextToggle();
                setTimeout(() => setIsOpen(true), 150);
            } else {
                setIsOpen(!isOpen);
            }
        } else {
            if (isMobile && toggleSidebar) {
                toggleSidebar();
            }
        }
    };

    // Style classes based on state
    const getItemClasses = () => {
        const baseClasses = "flex items-center gap-3 px-3 py-2 rounded-lg transition-all duration-200 group relative select-none cursor-pointer";
        const layoutClasses = isSidebarCollapsed && !isMobile ? "justify-center" : "";

        if (isExactActive && !hasChildren) {
            // Active item (exact match, no children)
            return `${baseClasses} ${layoutClasses} bg-primary/10 text-primary font-medium border border-primary/20`;
        }

        if (hasChildren && isOpen) {
            // Parent with open submenu
            return `${baseClasses} ${layoutClasses} bg-surface-highlight/50 text-foreground font-medium`;
        }

        if (isActive && hasChildren) {
            // Parent with active child (but not open)
            return `${baseClasses} ${layoutClasses} text-foreground hover:bg-surface-highlight`;
        }

        // Default state
        return `${baseClasses} ${layoutClasses} text-foreground-muted hover:bg-surface-highlight hover:text-foreground`;
    };

    return (
        <>
            <motion.div
                whileHover={{ scale: 1.02, x: 4 }}
                whileTap={{ scale: 0.98 }}
                transition={{ type: "spring", stiffness: 400, damping: 17 }}
            >
                <Link
                    href={hasChildren ? "#" : item.path}
                    onClick={handleClick}
                    title={isSidebarCollapsed && !isMobile ? item.name : ""}
                    className={getItemClasses()}
                >
                    {/* Active Indicator Bar */}
                    {isExactActive && !hasChildren && !isSidebarCollapsed && (
                        <div className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-5 bg-primary rounded-r-full" />
                    )}

                    {/* Icon */}
                    <item.icon
                        className={`w-[18px] h-[18px] transition-colors duration-200 shrink-0 ${isExactActive && !hasChildren ? "text-primary" : ""}`}
                    />

                    {/* Label & Chevron */}
                    {(!isSidebarCollapsed || isMobile) && (
                        <div className="flex-1 flex items-center justify-between overflow-hidden">
                            <span className={`text-[13px] whitespace-nowrap truncate ${depth > 0 ? "font-normal" : ""}`}>
                                {item.name}
                            </span>
                            {hasChildren && (
                                <motion.span
                                    animate={{ rotate: isOpen ? 180 : 0 }}
                                    transition={{ duration: 0.2 }}
                                    className="ml-2 opacity-40"
                                >
                                    <ChevronDown size={14} />
                                </motion.span>
                            )}
                        </div>
                    )}
                </Link>
            </motion.div>

            {/* Submenu */}
            <AnimatePresence>
                {hasChildren && isOpen && (!isSidebarCollapsed || isMobile) && (
                    <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2, ease: "easeInOut" }}
                        className="overflow-hidden"
                    >
                        <div className="ml-4 pl-3 py-1 space-y-0.5 border-l border-border/50">
                            {item.children?.map((child) => (
                                <SidebarItem
                                    key={child.path}
                                    item={child}
                                    isSidebarCollapsed={false}
                                    isMobile={isMobile}
                                    toggleSidebar={toggleSidebar}
                                    depth={depth + 1}
                                />
                            ))}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </>
    );
}
