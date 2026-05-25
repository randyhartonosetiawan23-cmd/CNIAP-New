// [2026-05-15] Antigravity / engineer@sistem.id
// CHANGE  : Full enterprise hardening - collapsed centering, tooltip fix, glow fix, use client restore
// REASON  : Multiple visual and functional bugs found during audit: icon alignment, tooltip positioning,
//           missing 'use client', invalid CSS filter syntax, and nav overflow in collapsed mode.
// IMPACT  : SidebarItem.tsx - navigation rendering in both collapsed and expanded states
// REF     : ADR-008, CNIAP-UI-AUDIT-2026-05-15

// [2026-05-25] engineer@sistem.id
// CHANGE  : Reworked sidebar rows into accessible link/button triggers with shared active matching and lighter row rendering.
// REASON  : Support enterprise operations navigation, remove href="#" parent triggers, and avoid per-item route subscriptions.
// IMPACT  : Sidebar item accessibility, collapsed flyouts, active-state rendering, mobile close behavior.
// REF     : SIDEBAR-ENTERPRISE-NOC-2026-05-25

"use client";

import { ChevronDown } from "@carbon/icons-react";
import Link from "next/link";
import { memo, useEffect, useMemo, useState } from "react";
import type { MouseEvent } from "react";
import { cn } from "@/lib/utils";
import {
    navItemIsActive,
    pathMatchesNav,
    type NavItem,
    type NavigationSearchParams,
} from "@/config/navigation";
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
    collapsed: boolean;
    depth?: number;
    pathname: string;
    searchParams: NavigationSearchParams;
    isMobile: boolean;
    onMobileNavigate: () => void;
}

interface SidebarItemTriggerProps {
    item: NavItem;
    collapsed: boolean;
    isExactActive: boolean;
    isActive: boolean;
    hasChildren: boolean;
    isOpen: boolean;
    depth: number;
    onParentClick: (event: MouseEvent<HTMLButtonElement>) => void;
    onLeafClick: () => void;
}

function SidebarItemTrigger({
    item,
    collapsed,
    isExactActive,
    isActive,
    hasChildren,
    isOpen,
    depth,
    onParentClick,
    onLeafClick,
}: SidebarItemTriggerProps) {
    const content = (
        <>
            {isExactActive && !hasChildren && (
                <span
                    aria-hidden="true"
                    className="absolute left-0 top-1.5 bottom-1.5 bg-primary w-[2px] z-10"
                />
            )}

            <NavIcon
                icon={item.icon}
                size={17}
                className={cn(
                    "shrink-0 transition-colors duration-150",
                    isExactActive ? "text-primary" : "text-zinc-500 group-hover:text-foreground/80",
                )}
            />

            <span className={cn(
                "flex items-center gap-2 min-w-0 flex-1 transition-[opacity,max-width] duration-200 ease-out whitespace-nowrap",
                collapsed ? "opacity-0 max-w-0 overflow-hidden pointer-events-none" : "opacity-100 max-w-[154px]"
            )}>
                <span className={cn(
                    "truncate tracking-tight transition-colors duration-150 text-[12px]",
                    isActive ? "text-foreground font-semibold" : "text-muted-foreground group-hover:text-foreground",
                )}>
                    {item.name}
                </span>
                {hasChildren && (
                    <NavIcon
                        icon={ChevronDown}
                        size={11}
                        className={cn(
                            "ml-auto shrink-0 transition-transform duration-150 text-muted-foreground/50",
                            isOpen && "rotate-180 text-primary",
                        )}
                    />
                )}
            </span>
        </>
    );

    const rowClassName = cn(
        "group relative flex items-center flex-nowrap overflow-hidden w-full rounded-none h-9 pr-3 gap-2.5",
        "transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70 focus-visible:ring-offset-0",
        collapsed ? "justify-center pl-0 pr-0" : "pl-[27.5px]",
        isExactActive && !hasChildren
            ? "text-primary bg-foreground/[0.06]"
            : "text-muted-foreground hover:text-foreground hover:bg-foreground/[0.04]",
        isActive && hasChildren && "text-foreground font-semibold bg-foreground/[0.025]",
    );

    const style = !collapsed && depth > 0 ? { paddingLeft: `${27.5 + depth * 8}px` } : undefined;

    if (hasChildren) {
        return (
            <button
                type="button"
                onClick={onParentClick}
                aria-expanded={isOpen}
                aria-label={collapsed ? item.name : undefined}
                className={rowClassName}
                style={style}
            >
                {content}
            </button>
        );
    }

    return (
        <Link
            href={item.path}
            onClick={onLeafClick}
            target={item.isExternal ? "_blank" : undefined}
            rel={item.isExternal ? "noopener noreferrer" : undefined}
            aria-current={isExactActive ? "page" : undefined}
            aria-label={collapsed ? item.name : undefined}
            className={rowClassName}
            style={style}
        >
            {content}
        </Link>
    );
}

export const SidebarItem = memo(function SidebarItem({
    item,
    collapsed,
    depth = 0,
    pathname,
    searchParams,
    isMobile,
    onMobileNavigate,
}: SidebarItemProps) {
    const hasChildren = (item.children?.length ?? 0) > 0;
    const isActive = useMemo(
        () => navItemIsActive(item, pathname, searchParams),
        [item, pathname, searchParams],
    );
    const isExactActive = useMemo(
        () => pathMatchesNav(item.path, pathname, searchParams),
        [item.path, pathname, searchParams],
    );
    const [isOpen, setIsOpen] = useState(isActive && hasChildren);
    const useCollapsedFlyout = collapsed && !isMobile && hasChildren;

    useEffect(() => {
        if (isActive && hasChildren) {
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setIsOpen(true);
        }
    }, [isActive, hasChildren]);

    const handleParentClick = (event: MouseEvent<HTMLButtonElement>) => {
        if (useCollapsedFlyout) return;
        event.preventDefault();
        setIsOpen((prev) => !prev);
    };

    const handleLeafClick = () => {
        if (isMobile) onMobileNavigate();
    };

    const trigger = (
        <SidebarItemTrigger
            item={item}
            collapsed={collapsed}
            isExactActive={isExactActive}
            isActive={isActive}
            hasChildren={hasChildren}
            isOpen={isOpen}
            depth={depth}
            onParentClick={handleParentClick}
            onLeafClick={handleLeafClick}
        />
    );

    return (
        <div className="select-none relative">
            {collapsed && !isMobile ? (
                hasChildren ? (
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
                        <DropdownMenuPortal>
                            <DropdownMenuContent
                                side="right"
                                sideOffset={8}
                                className="w-56 bg-popover border border-border/40 p-1 shadow-panel-soft z-[9999] rounded-sm"
                            >
                                <DropdownMenuLabel className="px-3 py-2 text-[10px] font-bold text-muted-foreground/80 uppercase tracking-[0.12em] border-b border-border/30 mb-1">
                                    {item.name}
                                </DropdownMenuLabel>
                                {item.children?.map((child) => {
                                    const childActive = pathMatchesNav(child.path, pathname, searchParams);
                                    return (
                                        <DropdownMenuItem
                                            key={child.path}
                                            asChild
                                            className="p-0 focus:bg-transparent"
                                        >
                                            <Link
                                                href={child.path}
                                                aria-current={childActive ? "page" : undefined}
                                                className={cn(
                                                    "flex items-center gap-2.5 px-2.5 py-2 rounded-sm transition-colors w-full text-[12px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70",
                                                    childActive
                                                        ? "bg-primary/10 text-primary font-semibold"
                                                        : "text-muted-foreground hover:text-foreground hover:bg-foreground/[0.05]",
                                                )}
                                            >
                                                <NavIcon icon={child.icon} size={15} className="shrink-0" />
                                                <span>{child.name}</span>
                                            </Link>
                                        </DropdownMenuItem>
                                    );
                                })}
                            </DropdownMenuContent>
                        </DropdownMenuPortal>
                    </DropdownMenu>
                ) : (
                    <TooltipRoot delayDuration={100}>
                        <TooltipTrigger asChild>{trigger}</TooltipTrigger>
                        <TooltipPortal>
                            <TooltipContent
                                side="right"
                                sideOffset={8}
                                avoidCollisions
                                className={cn(
                                    "z-[9999] py-1.5 px-3 rounded-sm",
                                    "bg-popover border border-border/40",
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

            <AnimatePresence initial={false}>
                {hasChildren && isOpen && !collapsed && (
                    <motion.div
                        key="submenu"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.16, ease: "easeInOut" }}
                        className="overflow-hidden"
                    >
                        <div className="pt-1 pb-1 space-y-px border-l border-border/25 ml-[2.375rem]">
                            {item.children?.map((child) => (
                                <SidebarItem
                                    key={child.path}
                                    item={child}
                                    collapsed={collapsed}
                                    depth={depth + 1}
                                    pathname={pathname}
                                    searchParams={searchParams}
                                    isMobile={isMobile}
                                    onMobileNavigate={onMobileNavigate}
                                />
                            ))}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
});

export type { NavItem };
