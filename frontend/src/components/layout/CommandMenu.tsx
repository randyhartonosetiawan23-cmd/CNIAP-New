// [2026-07-05] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Added explicit command-menu open event for click-driven global search.
// REASON  : Dispatching synthetic keyboard shortcuts from the header was brittle and made search feel non-functional.
// IMPACT  : Global header search, command menu open behavior, and keyboard/mouse UX parity.
// REF     : GLOBAL-HEADER-COMMAND-EVENT-2026-07-05

// [2026-05-25] engineer@sistem.id
// CHANGE  : Rewired command navigation to derive visible routes from NAVIGATION_CONFIG instead of a hardcoded route list.
// REASON  : Keep sidebar and command menu as one navigation source of truth with equivalent RBAC/feature visibility.
// IMPACT  : Global command menu navigation results and route discoverability.
// REF     : SIDEBAR-ENTERPRISE-NOC-2026-05-25

"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Command } from "cmdk";
import { LogOut, Search } from "lucide-react";
import { useRouter } from "@/lib/next-compat";
import { useAuth } from "@/context/AuthContext";
import { useFeatures } from "@/context/FeatureContext";
import {
    filterNavigationSections,
    flattenNavigationCommands,
    NAVIGATION_CONFIG,
    resolveNavigationRole,
} from "@/config/navigation";
import { NavIcon } from "@/components/ui/icons";

export function CommandMenu() {
    const [open, setOpen] = useState(false);
    const router = useRouter();
    const { logout, user } = useAuth();
    const { isEnabled } = useFeatures();
    const userRole = resolveNavigationRole(user);

    const navigationItems = useMemo(() => {
        const visibleSections = filterNavigationSections(
            NAVIGATION_CONFIG,
            userRole,
            (featureFlag) => isEnabled(featureFlag as Parameters<typeof isEnabled>[0])
        );

        return flattenNavigationCommands(visibleSections);
    }, [isEnabled, userRole]);

    useEffect(() => {
        const down = (e: KeyboardEvent) => {
            if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                setOpen((prev) => !prev);
            }
            if (e.key === "Escape") {
                setOpen(false);
            }
        };
        const openCommandMenu = () => setOpen(true);
        document.addEventListener("keydown", down);
        document.addEventListener("cniap:open-command-menu", openCommandMenu);
        return () => {
            document.removeEventListener("keydown", down);
            document.removeEventListener("cniap:open-command-menu", openCommandMenu);
        };
    }, []);

    const runCommand = (command: () => void) => {
        setOpen(false);
        command();
    };

    if (!open) return null;

    return (
        <div
            className="fixed inset-0 z-[100] bg-[rgba(0,0,0,0.78)] flex items-start justify-center pt-[15vh]"
            onClick={() => setOpen(false)}
        >
            <div
                className="w-full max-w-xl bg-surface-0 border border-border/50 rounded-sm shadow-panel overflow-hidden animate-in fade-in zoom-in-95 duration-150"
                onClick={(e) => e.stopPropagation()}
            >
                <Command label="Global Command Menu" className="bg-transparent">
                    <div className="flex items-center border-b border-border/40 px-4">
                        <Search className="mr-3 h-5 w-5 shrink-0 text-muted-foreground" />
                        <Command.Input
                            autoFocus
                            placeholder="Search pages and actions..."
                            className="flex h-14 w-full bg-transparent py-3 text-base outline-none placeholder:text-muted-foreground text-foreground"
                        />
                        <kbd className="hidden sm:inline-flex h-6 items-center gap-1 rounded-sm border border-border/50 bg-surface-1 px-2 font-mono text-[10px] font-medium text-muted-foreground">
                            ESC
                        </kbd>
                    </div>

                    <Command.List className="max-h-[25rem] overflow-y-auto p-2">
                        <Command.Empty className="py-8 text-center text-sm text-muted-foreground">
                            No results found.
                        </Command.Empty>

                        <Command.Group heading="Navigation" className="text-muted-foreground text-xs font-semibold uppercase tracking-wider px-2 py-2">
                            {navigationItems.map(({ item, keywords }) => (
                                <CommandItem
                                    key={item.path}
                                    icon={item.icon}
                                    onSelect={() => runCommand(() => router.push(item.path))}
                                    keywords={keywords}
                                >
                                    {item.name}
                                </CommandItem>
                            ))}
                        </Command.Group>

                        <Command.Group heading="Actions" className="text-muted-foreground text-xs font-semibold uppercase tracking-wider px-2 py-2 mt-2 border-t border-border/40 pt-3">
                            <CommandItem
                                icon={LogOut}
                                onSelect={() => runCommand(() => logout())}
                                keywords={["signout", "exit", "logout"]}
                            >
                                Sign Out
                            </CommandItem>
                        </Command.Group>
                    </Command.List>

                    <div className="border-t border-border/40 px-4 py-2 flex items-center justify-between text-xs text-muted-foreground">
                        <span>
                            <kbd className="px-1.5 py-0.5 bg-surface-1 rounded-sm text-[10px] mr-1">↑</kbd>
                            <kbd className="px-1.5 py-0.5 bg-surface-1 rounded-sm text-[10px] mr-1">↓</kbd>
                            to navigate
                        </span>
                        <span>
                            <kbd className="px-1.5 py-0.5 bg-surface-1 rounded-sm text-[10px] mr-1">↵</kbd>
                            to select
                        </span>
                    </div>
                </Command>
            </div>
        </div>
    );
}

interface CommandItemProps {
    children: React.ReactNode;
    icon?: React.ElementType;
    onSelect: () => void;
    keywords?: string[];
}

function CommandItem({ children, icon, onSelect, keywords = [] }: CommandItemProps) {
    return (
        <Command.Item
            onSelect={onSelect}
            keywords={keywords}
            className="flex items-center gap-3 px-3 py-2.5 rounded-sm text-sm text-foreground/80 hover:bg-foreground/[0.06] hover:text-foreground cursor-pointer aria-selected:bg-primary/10 aria-selected:text-foreground transition-colors focus-visible:outline-none"
        >
            {icon && <NavIcon icon={icon} size={16} className="shrink-0 text-muted-foreground" />}
            <span>{children}</span>
        </Command.Item>
    );
}
