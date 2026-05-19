// [2026-05-15] Antigravity / engineer@sistem.id
// CHANGE  : Full enterprise hardening - collapsed centering, tooltip fix, glow fix, use client restore
// REASON  : Multiple visual and functional bugs found during audit: icon alignment, tooltip positioning,
//           missing 'use client', invalid CSS filter syntax, and nav overflow in collapsed mode.
// IMPACT  : SidebarItem.tsx — navigation rendering in both collapsed and expanded states
// REF     : ADR-008, CNIAP-UI-AUDIT-2026-05-15

"use client";

import { ChevronDown } from "@carbon/icons-react";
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
    TooltipArrow,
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

function pathMatchesNav(
    navPath: string,
    pathname: string,
    searchParams: ReturnType<typeof useSearchParams>
): boolean {
    const [rawBase, query] = navPath.split("?");
    const base = normalizePath(rawBase);
    const normalizedPathname = normalizePath(pathname);

    // Exact match for root-level modules to avoid highlighting parent on all children
    const roots = [
        "/radius", "/dashboard", "/billing", "/infrastructure",
        "/monitoring", "/analytics", "/settings", "/profile",
    ];
    if (roots.includes(base)) {
        if (normalizedPathname !== base) return false;
    } else {
        if (normalizedPathname !== base && !normalizedPathname.startsWith(`${base}/`)) return false;
    }

    if (!query) return true;
    const expected = new URLSearchParams(query);
    for (const [k, v] of expected.entries()) {
        if (searchParams.get(k) !== v) return false;
    }
    return true;
}

// ============================================================
// SidebarItemTrigger — The visual row for a single nav item
// KEY DESIGN DECISIONS:
// - collapsed=true  → 72px wide sidebar: icon must be centered with justify-center
// - collapsed=false → 240px wide sidebar: icon + label
// - Icon center must stay at 36px in BOTH modes to avoid jitter
// ============================================================
function SidebarItemTrigger({
    item,
    collapsed,
    isExactActive,
    isActive,
    hasChildren,
    handleClick,
    isOpen,
    depth = 0,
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
            whileHover={!collapsed ? { x: 1 } : {}}
            transition={{ duration: 0.15, ease: [0.2, 0, 0, 1] }}
        >
            <Link
                href={hasChildren ? "#" : item.path}
                onClick={handleClick}
                target={item.isExternal ? "_blank" : undefined}
                rel={item.isExternal ? "noopener noreferrer" : undefined}
                aria-expanded={hasChildren ? isOpen : undefined}
                role={hasChildren ? "button" : undefined}
                className={cn(
                    "group relative flex items-center flex-nowrap overflow-hidden w-full transition-colors duration-150 rounded-none h-[28px] pl-[27.5px] pr-3 gap-2.5",
                    isExactActive && !hasChildren
                        ? "text-primary bg-foreground/[0.06]"
                        : "text-muted-foreground hover:text-foreground hover:bg-foreground/[0.04]",
                    isActive && hasChildren && "text-foreground font-semibold",
                )}
                style={!collapsed && depth > 0 ? { paddingLeft: `${27.5 + depth * 8}px` } : undefined}
            >
                {/* Active indicator — 2px primary bar */}
                {isExactActive && !hasChildren && (
                    <motion.div
                        layoutId="activeTab"
                        layout
                        initial={false}
                        transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
                        className="absolute left-0 top-1.5 bottom-1.5 bg-primary w-[2px] z-10"
                        style={{ boxShadow: "0 0 10px var(--color-primary)" }}
                    />
                )}

                {/* Icon — Fixed 17px, perfectly centered axis at 36px */}
                <NavIcon
                    icon={item.icon}
                    size={17}
                    className={cn(
                        "shrink-0 transition-colors duration-200",
                        isExactActive
                            ? "text-primary"
                            : "text-zinc-500 group-hover:text-foreground/80",
                    )}
                />

                {/* Label + Chevron — smoothly transitions width & opacity to prevent content popping */}
                <span className={cn(
                    "flex items-center gap-2 min-w-0 flex-1 transition-all duration-300 ease-in-out whitespace-nowrap",
                    collapsed ? "opacity-0 max-w-0 overflow-hidden pointer-events-none" : "opacity-100 max-w-[150px]"
                )}>
                    <span className={cn(
                        "truncate tracking-tight transition-colors duration-150 text-[12px]",
                        isActive
                            ? "text-foreground font-semibold"
                            : "text-muted-foreground group-hover:text-foreground",
                    )}>
                        {item.name}
                    </span>
                    {hasChildren && (
                        <NavIcon
                            icon={ChevronDown}
                            size={11}
                            className={cn(
                                "ml-auto shrink-0 transition-transform duration-200 text-muted-foreground/50",
                                isOpen && "rotate-180 text-primary",
                            )}
                        />
                    )}
                </span>
            </Link>
        </motion.div>
    );
}

// ============================================================
// SidebarItem — Smart wrapper that adds Tooltip (collapsed leaf)
//              or Dropdown (collapsed parent) behavior
// ============================================================
export function SidebarItem({ item, collapsed = false, depth = 0 }: SidebarItemProps) {
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const { toggleSidebar, isMobile } = useLayout();
    const [isOpen, setIsOpen] = useState(false);

    const isActive = useMemo(
        () =>
            pathMatchesNav(item.path, pathname, searchParams) ||
            (item.children?.some((child) => pathMatchesNav(child.path, pathname, searchParams)) ?? false),
        [item, pathname, searchParams],
    );

    const isExactActive = useMemo(
        () => pathMatchesNav(item.path, pathname, searchParams),
        [item.path, pathname, searchParams],
    );
    const hasChildren = (item.children?.length ?? 0) > 0;

    // Auto-open submenu if a child route is active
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
                setIsOpen((prev) => !prev);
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
                    // Collapsed + has children → Dropdown flyout
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <button
                                className="w-full block p-0 m-0 border-none bg-transparent focus:outline-none"
                                aria-label={item.name}
                            >
                                {trigger}
                            </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuPortal>
                            <DropdownMenuContent
                                side="right"
                                sideOffset={8}
                                className="w-52 bg-popover/98 backdrop-blur-xl border border-border/25 p-1 shadow-2xl z-[9999] rounded-md"
                            >
                                <DropdownMenuLabel className="px-3 py-1.5 text-[10px] font-bold text-muted-foreground/70 uppercase tracking-[0.12em] border-b border-border/20 mb-1">
                                    {item.name}
                                </DropdownMenuLabel>
                                {item.children?.map((child) => (
                                    <DropdownMenuItem
                                        key={child.path}
                                        asChild
                                        className="p-0 focus:bg-transparent"
                                    >
                                        <Link
                                            href={child.path}
                                            className={cn(
                                                "flex items-center gap-2.5 px-2.5 py-1.5 rounded-sm transition-colors w-full text-[12px]",
                                                pathMatchesNav(child.path, pathname, searchParams)
                                                    ? "bg-primary/10 text-primary font-semibold"
                                                    : "text-muted-foreground hover:text-foreground hover:bg-foreground/[0.05]",
                                            )}
                                        >
                                            <NavIcon icon={child.icon} size={15} className="shrink-0" />
                                            <span>{child.name}</span>
                                        </Link>
                                    </DropdownMenuItem>
                                ))}
                            </DropdownMenuContent>
                        </DropdownMenuPortal>
                    </DropdownMenu>
                ) : (
                    // Collapsed + leaf → Tooltip label on hover
                    <TooltipRoot delayDuration={100}>
                        <TooltipTrigger asChild>
                            <button
                                className="w-full block p-0 m-0 border-none bg-transparent focus:outline-none"
                                aria-label={item.name}
                            >
                                {trigger}
                            </button>
                        </TooltipTrigger>
                        <TooltipPortal>
                            <TooltipContent
                                side="right"
                                sideOffset={8}
                                avoidCollisions
                                className={cn(
                                    "z-[9999] py-1.5 px-3 rounded-sm",
                                    "bg-popover border border-border/30",
                                    "text-foreground text-[11.5px] font-semibold tracking-tight",
                                    "shadow-lg",
                                    "data-[state=delayed-open]:animate-in data-[state=delayed-open]:fade-in-0 data-[state=delayed-open]:zoom-in-95",
                                    "data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95",
                                )}
                            >
                                {item.name}
                                <TooltipArrow
                                    width={8}
                                    height={4}
                                    className="fill-popover"
                                    style={{ filter: "drop-shadow(0 1px 0 hsl(var(--border) / 0.3))" }}
                                />
                            </TooltipContent>
                        </TooltipPortal>
                    </TooltipRoot>
                )
            ) : (
                trigger
            )}

            {/* Submenu accordion — expanded mode only */}
            <AnimatePresence initial={false}>
                {hasChildren && isOpen && !collapsed && (
                    <motion.div
                        key="submenu"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.18, ease: "easeInOut" }}
                        className="overflow-hidden"
                    >
                        <div className="pt-0.5 pb-1 space-y-0 border-l border-border/20 ml-[2.375rem]">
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
