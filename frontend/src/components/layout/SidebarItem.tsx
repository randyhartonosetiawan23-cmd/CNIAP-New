"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState, useMemo } from "react";
import { useLayout } from "@/context/LayoutContext";
import { cn } from "@/lib/utils";
import type { NavItem } from "@/config/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { 
    TooltipRoot,
    TooltipTrigger,
    TooltipContent,
    TooltipPortal,
    TooltipArrow
} from "@/components/ui/Tooltip";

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
    const roots = ["/radius", "/dashboard", "/hotspot", "/infrastructure", "/monitoring", "/analytics", "/settings", "/profile"];
    if (roots.includes(base)) {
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

    const isActive = useMemo(() => 
        pathMatchesNav(item.path, pathname, searchParams) ||
        (item.children && item.children.some((child) => pathMatchesNav(child.path, pathname, searchParams))),
        [item, pathname, searchParams]);

    const isExactActive = useMemo(() => pathMatchesNav(item.path, pathname, searchParams), [item.path, pathname, searchParams]);
    const hasChildren = item.children && item.children.length > 0;

    // [2026-05-01] engineer@sistem.id
    // CHANGE  : Moved path-change logic to useEffect.
    // REASON  : Prevent state updates during render which causes UI lag and "broken" animation frames.
    // IMPACT  : Sidebar navigation smoothness.
    // [2026-05-01] engineer@sistem.id
    // CHANGE  : Render-phase state synchronization.
    // REASON  : React recommendation for updating state based on prop changes (pathname).
    //           Avoids useEffect cascading renders and fixes lint error.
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
            <TooltipRoot delayDuration={0}>
                <TooltipTrigger asChild>
                    <Link
                        href={hasChildren ? "#" : item.path}
                        onClick={handleClick}
                        target={item.isExternal ? "_blank" : undefined}
                        rel={item.isExternal ? "noopener noreferrer" : undefined}
                        aria-expanded={hasChildren ? isOpen : undefined}
                        role={hasChildren ? "button" : undefined}
                        className={cn(
                        "group flex items-center gap-2.5 px-2 py-1.5 text-[12.5px] font-medium transition-colors duration-150 relative rounded-md mx-1",
                            collapsed ? "justify-center px-0 py-2.5 mx-0 rounded-none w-full" : "",
                            isExactActive && !hasChildren
                                ? "text-zinc-100 bg-white/[0.07]"
                                : "text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.04]",
                            isActive && hasChildren && "text-zinc-100"
                        )}
                        style={collapsed ? undefined : { marginLeft: depth > 0 ? `${depth * 10}px` : "0px" }}
                    >
                        {isExactActive && !hasChildren && !collapsed && (
                            <motion.div
                                layoutId="activeTab"
                                layout
                                initial={false}
                                transition={{ 
                                    type: "spring", 
                                    stiffness: 400, 
                                    damping: 38,
                                    mass: 1
                                }}
                                className="absolute left-[-4px] top-[22%] h-[56%] w-[2px] bg-blue-500 rounded-r-sm z-10"
                            />
                        )}

                        <item.icon
                            className={cn(
                                "shrink-0 transition-colors duration-150",
                                collapsed ? "w-[18px] h-[18px]" : "w-4 h-4",
                                isExactActive
                                    ? "text-blue-400"
                                    : "text-zinc-500 group-hover:text-zinc-300"
                            )}
                        />

                        {!collapsed && (
                            <div className="flex-1 flex items-center justify-between overflow-hidden">
                                <span className={cn(
                                    "truncate",
                                    isActive ? "text-zinc-100" : "text-zinc-400 group-hover:text-zinc-200"
                                )}>
                                    {item.name}
                                </span>
                                {hasChildren && (
                                    <ChevronDown
                                        size={13}
                                        className={cn(
                                            "transition-transform duration-200 text-zinc-600",
                                            isOpen && "rotate-180"
                                        )}
                                    />
                                )}
                            </div>
                        )}
                    </Link>
                </TooltipTrigger>
                
                {collapsed && (
                    <TooltipPortal>
                        <TooltipContent 
                            side="right" 
                            sideOffset={12} 
                            className="bg-zinc-900 border border-zinc-800 text-zinc-100 text-[10px] font-bold uppercase tracking-widest px-3 py-1.5 rounded-none shadow-2xl z-[9999]"
                        >
                            {item.name}
                            <TooltipArrow className="fill-zinc-800" />
                        </TooltipContent>
                    </TooltipPortal>
                )}
            </TooltipRoot>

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
                        {/* [2026-05-01] CHANGE: Submenu connector border matches new sidebar bg (#1f2230), no visual pollution */}
                        <div className="mt-0.5 mb-0.5 space-y-0.5 border-l border-[#1f2230] ml-4 pl-1">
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
