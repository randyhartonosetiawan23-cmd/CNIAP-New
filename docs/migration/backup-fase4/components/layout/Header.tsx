// [2026-05-25] engineer@sistem.id
// CHANGE  : Reduced fixed header blur/shadow intensity to align with the enterprise NOC sidebar surface.
// REASON  : Avoid decorative global effects and reduce repaint cost on persistent layout chrome.
// IMPACT  : Header visual density and global layout rendering.
// REF     : SIDEBAR-ENTERPRISE-NOC-2026-05-25

"use client";

import { useLayout } from "@/context/LayoutContext";
import { TimeRangeSelector } from "@/context/TimeRangeContext";
import { Menu, Search, Settings, Monitor } from "lucide-react";
import { useState } from "react";
import { NotificationCenter } from "./NotificationCenter";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { RealtimeStatusDot } from "@/components/ui/RealtimeStatusDot";
import { cn } from "@/lib/utils";


export default function Header() {
    const { isMobile, toggleSidebar, isTheaterMode, toggleTheaterMode } = useLayout();
    const [searchQuery, setSearchQuery] = useState("");

    return (
        <header className="sticky top-0 z-40 w-full border-b border-border/40 bg-surface-0/95 shadow-[0_2px_12px_rgba(0,0,0,0.18)]">
            <div className="max-w-[1600px] mx-auto flex h-14 items-center px-4 md:px-6 lg:px-8 gap-4">

                {/* Mobile Toggle */}
                {isMobile && (
                    <Button variant="ghost" size="icon" onClick={toggleSidebar} className="lg:hidden text-muted-foreground hover:text-foreground" aria-label="Toggle Sidebar">
                        <Menu className="w-4 h-4" />
                    </Button>
                )}

                {/* Global Search - Unified Workspace Style */}
                <div className="hidden md:flex flex-1 max-w-xl">
                    <div className="relative w-full group">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-600 group-focus-within:text-primary transition-all duration-300" aria-hidden="true" />
                        <Input
                            aria-label="Global Search"
                            placeholder="Operational Search (⌘K)"
                            className="pl-10 pr-12 bg-surface-1/50 border-border/40 focus:border-primary/40 h-9 rounded-none shadow-none transition-all duration-300 text-[12px] font-medium tracking-tight placeholder:text-zinc-700 text-zinc-100"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                        <div className="absolute right-3 top-1/2 -translate-y-1/2 hidden lg:flex items-center gap-1.5 bg-surface-2 px-1.5 py-0.5 border border-border/40 text-[9px] font-bold text-zinc-500 select-none pointer-events-none tracking-tight" aria-hidden="true">
                            <span>⌘</span><span>K</span>
                        </div>
                    </div>
                </div>

                {/* Right Actions - UniFi-style Console Control */}
                <div className="ml-auto flex items-center gap-1.5">

                    {/* Time Range Selector Wrapper */}
                    <div className="hidden sm:block">
                        <TimeRangeSelector />
                    </div>

                    <div className="w-[1px] h-4 bg-border/40 mx-2 hidden sm:block" aria-hidden="true" />

                    {/* Realtime connection indicator */}
                    <div className="hidden lg:flex items-center px-2 py-1 bg-surface-1 border border-border/40 shadow-inner">
                        <RealtimeStatusDot />
                        <span className="ml-2 text-[10px] font-bold text-zinc-500 tracking-wider">LIVE</span>
                    </div>

                    <div className="w-[1px] h-4 bg-border/40 mx-2 hidden lg:block" aria-hidden="true" />

                    {/* Notifications */}
                    <NotificationCenter />

                    {/* Settings Shortcut */}
                    <Button variant="ghost" size="icon" className="h-9 w-9 text-muted-foreground hover:text-foreground hover:bg-surface-highlight rounded-none transition-all border border-transparent hover:border-border/60" aria-label="Settings">
                        <Settings className="w-4 h-4" aria-hidden="true" />
                    </Button>

                    <div className="w-[1px] h-4 bg-border/40 mx-2" aria-hidden="true" />

                    {/* [2026-05-17] engineer@sistem.id
                    // CHANGE  : Renamed NOC toggle button to FULLSCREEN and simplified labels.
                    // REASON  : Professional clarity and alignment with standard full screen nomenclature.
                    // IMPACT  : Header.tsx navigation buttons
                    // REF     : NOC-HEADER-POLISH */}
                    <button
                        onClick={toggleTheaterMode}
                        className={cn(
                            "h-9 px-3 flex items-center gap-2 rounded-none transition-all duration-300 border font-bold text-[10px] tracking-widest uppercase",
                            isTheaterMode
                                ? "bg-primary border-primary text-white shadow-[0_0_20px_rgba(0,111,255,0.3)]"
                                : "text-muted-foreground border-border/40 hover:text-primary hover:border-primary/40 hover:bg-primary/5"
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
