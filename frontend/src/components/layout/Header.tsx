// [2026-07-05] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Converted global search from popup command menu to inline search with dropdown.
// REASON  : Popup overlay was disruptive for quick page navigation; inline search is more natural.
// IMPACT  : Global header search behavior and navigation UX.
// REF     : INLINE-SEARCH-2026-07-05

"use client";

import { useRouter } from "@/lib/next-compat";
import { useLayout } from "@/context/LayoutContext";
import { useAuth } from "@/context/AuthContext";
import { useFeatures } from "@/context/FeatureContext";
import { TimeRangeSelector } from "@/context/TimeRangeContext";
import {
    filterNavigationSections,
    flattenNavigationCommands,
    NAVIGATION_CONFIG,
    resolveNavigationRole,
} from "@/config/navigation";
import { Menu, Search, Settings, Monitor } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NotificationCenter } from "./NotificationCenter";
import { Button } from "@/components/ui/Button";
import { RealtimeStatusDot } from "@/components/ui/RealtimeStatusDot";
import { AppLogo } from "./AppLogo";
import { NavIcon } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

export default function Header() {
    const router = useRouter();
    const { isMobile, toggleSidebar, isTheaterMode, toggleTheaterMode } = useLayout();
    const { user } = useAuth();
    const { isEnabled } = useFeatures();
    const userRole = resolveNavigationRole(user);

    const [query, setQuery] = useState("");
    const [isOpen, setIsOpen] = useState(false);
    const [activeIndex, setActiveIndex] = useState(0);
    const inputRef = useRef<HTMLInputElement>(null);
    const dropdownRef = useRef<HTMLDivElement>(null);

    const navigationItems = useMemo(() => {
        const visibleSections = filterNavigationSections(
            NAVIGATION_CONFIG,
            userRole,
            (flag) => isEnabled(flag as Parameters<typeof isEnabled>[0])
        );
        return flattenNavigationCommands(visibleSections);
    }, [isEnabled, userRole]);

    const filtered = useMemo(() => {
        if (!query.trim()) return navigationItems.slice(0, 8);
        const q = query.toLowerCase();
        return navigationItems.filter((item) =>
            item.keywords.some((kw) => kw.toLowerCase().includes(q))
        ).slice(0, 10);
    }, [query, navigationItems]);

    const navigateTo = useCallback(
        (path: string) => {
            setIsOpen(false);
            setQuery("");
            router.push(path);
        },
        [router]
    );

    // ⌘K / Ctrl+K to focus search
    useEffect(() => {
        const handler = (e: KeyboardEvent) => {
            if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                inputRef.current?.focus();
            }
        };
        document.addEventListener("keydown", handler);
        return () => document.removeEventListener("keydown", handler);
    }, []);

    // Close dropdown on click outside
    useEffect(() => {
        if (!isOpen) return;
        const handler = (e: MouseEvent) => {
            if (
                dropdownRef.current &&
                !dropdownRef.current.contains(e.target as Node) &&
                inputRef.current &&
                !inputRef.current.contains(e.target as Node)
            ) {
                setIsOpen(false);
            }
        };
        document.addEventListener("mousedown", handler);
        return () => document.removeEventListener("mousedown", handler);
    }, [isOpen]);

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === "ArrowDown") {
            e.preventDefault();
            setActiveIndex((i) => Math.min(i + 1, filtered.length - 1));
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActiveIndex((i) => Math.max(i - 1, 0));
        } else if (e.key === "Enter" && filtered[activeIndex]) {
            e.preventDefault();
            navigateTo(filtered[activeIndex].item.path);
        } else if (e.key === "Escape") {
            setIsOpen(false);
            inputRef.current?.blur();
        }
    };



    return (
        <header className="sticky top-0 z-40 w-full border-b border-border/40 bg-surface-0">
            <div className="mx-auto flex h-12 max-w-[1600px] items-center gap-3 px-4 md:px-6 lg:px-8">

                {/* Mobile Toggle */}
                {isMobile && (
                    <Button variant="ghost" size="icon" onClick={toggleSidebar} className="lg:hidden text-muted-foreground hover:text-foreground" aria-label="Toggle Sidebar">
                        <Menu className="w-4 h-4" />
                    </Button>
                )}

                {/* Brand Logo - visible on mobile when sidebar is hidden */}
                {isMobile && (
                    <div className="flex items-center shrink-0">
                        <AppLogo variant="symbol" size={30} animate={false} />
                    </div>
                )}

                {/* Global Inline Search */}
                <div className="hidden md:flex flex-1 max-w-xl relative">
                    <div className="relative w-full">
                        <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 shrink-0 text-zinc-600" aria-hidden="true" />
                        <input
                            ref={inputRef}
                            type="text"
                            value={query}
                            onChange={(e) => {
                                setQuery(e.target.value);
                                setActiveIndex(0);
                                setIsOpen(true);
                            }}
                            onFocus={() => setIsOpen(true)}
                            onKeyDown={handleKeyDown}
                            placeholder="Search pages..."
                            className="h-8 w-full border border-border/35 bg-surface-1/35 pl-9 pr-14 text-[12px] font-medium text-foreground placeholder:text-zinc-500 transition-colors hover:border-border/60 hover:bg-surface-1/55 focus:border-primary/50 focus:bg-surface-1/70 focus:outline-none focus:ring-1 focus:ring-primary/30"
                            aria-label="Search pages and navigation"
                            aria-expanded={isOpen && filtered.length > 0}
                            aria-autocomplete="list"
                            role="combobox"
                        />
                        <kbd className="absolute right-2.5 top-1/2 -translate-y-1/2 hidden items-center gap-0.5 border border-border/35 bg-surface-2/70 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-zinc-500 lg:inline-flex" aria-hidden="true">
                            <span>⌘</span><span>K</span>
                        </kbd>
                    </div>

                    {/* Inline Dropdown Results */}
                    {isOpen && filtered.length > 0 && (
                        <div
                            ref={dropdownRef}
                            className="absolute top-full left-0 z-50 mt-1 w-full overflow-hidden rounded-md border border-border/50 bg-popover shadow-panel"
                            role="listbox"
                        >
                            {filtered.map(({ item, sectionTitle }, idx) => (
                                <button
                                    key={item.path}
                                    role="option"
                                    aria-selected={idx === activeIndex}
                                    onMouseEnter={() => setActiveIndex(idx)}
                                    onClick={() => navigateTo(item.path)}
                                    className={cn(
                                        "flex w-full items-center gap-3 px-3 py-2 text-left text-[12px] transition-colors",
                                        idx === activeIndex
                                            ? "bg-primary/10 text-foreground"
                                            : "text-muted-foreground hover:bg-foreground/[0.04] hover:text-foreground"
                                    )}
                                >
                                    <NavIcon icon={item.icon} size={14} className="shrink-0 opacity-60" />
                                    <span className="flex-1 truncate font-medium">{item.name}</span>
                                    {sectionTitle && (
                                        <span className="hidden text-[9px] font-semibold uppercase tracking-wider text-zinc-600 sm:inline">
                                            {sectionTitle}
                                        </span>
                                    )}
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {/* Right Actions */}
                <div className="ml-auto flex items-center gap-1">

                    {/* Time Range Selector Wrapper */}
                    <div className="hidden sm:block">
                        <TimeRangeSelector />
                    </div>

                    <div className="hidden h-4 w-px bg-border/30 sm:block" aria-hidden="true" />

                    {/* Realtime connection indicator */}
                    <div className="hidden lg:block">
                        <RealtimeStatusDot />
                    </div>

                    <div className="hidden h-4 w-px bg-border/30 lg:block" aria-hidden="true" />

                    {/* Notifications */}
                    <NotificationCenter />

                    {/* Settings Shortcut */}
                    <Button variant="ghost" size="icon" onClick={() => router.push("/settings")} className="h-8 w-8 rounded-none border border-transparent text-muted-foreground transition-colors hover:border-border/45 hover:bg-surface-highlight hover:text-foreground" aria-label="Open settings">
                        <Settings className="w-4 h-4" aria-hidden="true" />
                    </Button>

                    <div className="h-4 w-px bg-border/30" aria-hidden="true" />

                    <button
                        onClick={toggleTheaterMode}
                        className={cn(
                            "flex h-8 items-center gap-2 rounded-none border px-3 text-[10px] font-semibold uppercase tracking-wider transition-colors",
                            isTheaterMode
                                ? "border-primary/70 bg-primary/90 text-white"
                                : "border-border/35 text-muted-foreground hover:border-border/60 hover:bg-surface-highlight hover:text-foreground"
                        )}
                        title={isTheaterMode ? "Exit Fullscreen" : "Enter Fullscreen"}
                        aria-label={isTheaterMode ? "Exit Fullscreen" : "Enter Fullscreen"}
                    >
                        <Monitor className="w-3.5 h-3.5" aria-hidden="true" />
                        <span className="hidden lg:inline">FULLSCREEN</span>
                    </button>
                </div>
            </div>
        </header>
    );
}
