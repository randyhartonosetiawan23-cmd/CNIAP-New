"use client";

import { CaretDown } from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState, useMemo, useEffect } from "react";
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
import {
    DropdownMenu,
    DropdownMenuTrigger,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuPortal,
} from "@/components/ui/DropdownMenu";
import { NavIcon } from "@/components/ui/icons";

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

function SidebarItemTrigger({
    item,
    collapsed,
    isExactActive,
    isActive,
    hasChildren,
    handleClick,
    isOpen,
    depth = 0
}: {
    item: NavItem;
    collapsed: boolean;
    isExactActive: boolean;
    isActive: boolean;
    hasChildren: boolean;
    handleClick: (e: React.MouseEvent) => void;
    isOpen: boolean;
    depth?: number;
}) {
    return (
        <motion.div
            className="w-full block"
            whileHover={!collapsed ? { x: 2 } : {}}
            transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
        >
            <Link
                href={hasChildren ? "#" : item.path}
                onClick={handleClick}
                target={item.isExternal ? "_blank" : undefined}
                rel={item.isExternal ? "noopener noreferrer" : undefined}
                aria-expanded={hasChildren ? isOpen : undefined}
                role={hasChildren ? "button" : undefined}
                className={cn(
                    "group flex items-center gap-2 px-6 py-2 text-[13.5px] font-medium transition-all duration-200 relative rounded-none mx-0",
                    collapsed ? "justify-start px-6 py-2 mx-0 w-full" : "",
                    isExactActive && !hasChildren
                        ? "text-zinc-100 bg-white/[0.06] shadow-[inset_0_0_12px_rgba(255,255,255,0.01)] font-semibold"
                        : "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04]",
                    isActive && hasChildren && "text-zinc-100 font-semibold"
                )}
                style={collapsed ? undefined : { marginLeft: depth > 0 ? `${depth * 8}px` : "0px" }}
            >
                {isExactActive && !hasChildren && (
                    <motion.div
                        layoutId="activeTab"
                        layout
                        initial={false}
                        transition={{
                            duration: 0.2,
                            ease: [0.2, 0, 0, 1]
                        }}
                        className={cn(
                            "absolute left-0 bg-primary shadow-[0_0_12px_rgba(0,111,255,0.3)] z-10 w-[2px]",
                            collapsed ? "top-4 bottom-4" : "top-1 bottom-1"
                        )}
                    />
                )}

                <NavIcon
                    icon={item.icon}
                    className={cn(
                        "shrink-0 transition-all duration-300",
                        collapsed ? "w-[20px] h-[20px]" : "w-5 h-5",
                        isExactActive
                            ? "text-primary drop-shadow-[0_0_8px_rgba(0,111,255,0.4)]"
                            : "text-zinc-500 group-hover:text-zinc-300"
                    )}
                />

                <AnimatePresence>
                    {!collapsed && (
                        <motion.div
                            initial={{ opacity: 0, x: -8 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -8 }}
                            transition={{ duration: 0.2, ease: "easeOut" }}
                            className="flex-1 flex items-center justify-between overflow-hidden"
                        >
                            <span className={cn(
                                "truncate tracking-tight transition-colors duration-200",
                                isActive ? "text-zinc-100 font-bold" : "text-muted-foreground group-hover:text-zinc-200"
                            )}>
                                {item.name}
                            </span>
                            {hasChildren && (
                                <NavIcon
                                    icon={CaretDown}
                                    size={12}
                                    className={cn(
                                        "transition-transform duration-300 text-zinc-700",
                                        isOpen && "rotate-180 text-primary"
                                    )}
                                />
                            )}
                        </motion.div>
                    )}
                </AnimatePresence>
            </Link>
        </motion.div>
    );
}

export function SidebarItem({ item, collapsed = false, depth = 0 }: SidebarItemProps) {
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const { toggleSidebar, isMobile } = useLayout();
    const [isOpen, setIsOpen] = useState(false);

    const isActive = useMemo(() =>
        pathMatchesNav(item.path, pathname, searchParams) ||
        (item.children && item.children.some((child) => pathMatchesNav(child.path, pathname, searchParams))),
        [item, pathname, searchParams]);

    const isExactActive = useMemo(() => pathMatchesNav(item.path, pathname, searchParams), [item.path, pathname, searchParams]);
    const hasChildren = item.children && item.children.length > 0;

    useEffect(() => {
        if (isActive && hasChildren) {
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setIsOpen(true);
        }
    }, [isActive, hasChildren]);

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

    const trigger = (
        <SidebarItemTrigger
            item={item}
            collapsed={collapsed}
            isExactActive={isExactActive}
            isActive={isActive}
            hasChildren={hasChildren}
            handleClick={handleClick}
            isOpen={isOpen}
            depth={depth}
        />
    );

    return (
        <div className="select-none relative">
            {collapsed && !isMobile ? (
                hasChildren ? (
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <button className="w-full flex p-0 m-0 border-none bg-transparent focus:outline-none text-left">
                                {trigger}
                            </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuPortal>
                            <DropdownMenuContent
                                side="right"
                                sideOffset={12}
                                className="w-56 bg-[#0a0a14]/95 backdrop-blur-xl border border-white/[0.05] p-1.5 shadow-2xl z-[9999]"
                            >
                                <DropdownMenuLabel className="px-3 py-2 text-[11px] font-bold text-zinc-500 uppercase tracking-widest border-b border-white/[0.05] mb-1">
                                    {item.name}
                                </DropdownMenuLabel>
                                {item.children?.map((child) => (
                                    <DropdownMenuItem key={child.path} asChild className="p-0 focus:bg-transparent">
                                        <Link
                                            href={child.path}
                                            className={cn(
                                                "flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all w-full",
                                                pathMatchesNav(child.path, pathname, searchParams)
                                                    ? "bg-white/[0.08] text-white font-bold"
                                                    : "text-zinc-400 hover:text-white hover:bg-white/[0.05]"
                                            )}
                                        >
                                            <NavIcon icon={child.icon} size={16} />
                                            <span className="text-[13px] font-medium">{child.name}</span>
                                        </Link>
                                    </DropdownMenuItem>
                                ))}
                            </DropdownMenuContent>
                        </DropdownMenuPortal>
                    </DropdownMenu>
                ) : (
                    <TooltipRoot delayDuration={0}>
                        <TooltipTrigger asChild>
                            <button className="w-full flex p-0 m-0 border-none bg-transparent focus:outline-none text-left">
                                {trigger}
                            </button>
                        </TooltipTrigger>
                        <TooltipPortal>
                            <TooltipContent
                                side="right"
                                sideOffset={12}
                                className="bg-zinc-900 border border-white/[0.05] text-zinc-100 text-[11px] font-bold px-3 py-1.5 rounded-none shadow-2xl z-[9999]"
                            >
                                {item.name}
                                <TooltipArrow className="fill-white/[0.05]" />
                            </TooltipContent>
                        </TooltipPortal>
                    </TooltipRoot>
                )
            ) : (
                trigger
            )}

            {/* Submenu with Smooth Animation */}
            <AnimatePresence>
                {hasChildren && isOpen && !collapsed && (
                    <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.2, ease: "easeInOut" }}
                        className="overflow-hidden bg-white/[0.01]"
                    >
                        <div className="space-y-0.5 border-l border-border/20 ml-5">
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
