"use client";

import { useLayout } from "@/context/LayoutContext";
import { TimeRangeSelector } from "@/context/TimeRangeContext";
import { Menu, Search, Settings, Monitor } from "lucide-react";
import { useState } from "react";
import { NotificationCenter } from "./NotificationCenter";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { RealtimeStatusDot } from "@/components/ui/RealtimeStatusDot";

// Removed unused cn import

export default function Header() {
    const { isMobile, toggleSidebar, isTheaterMode, toggleTheaterMode } = useLayout();
    const [searchQuery, setSearchQuery] = useState("");

    return (
        <header className="sticky top-0 z-30 w-full border-b border-border/70 bg-surface-0/85 backdrop-blur-2xl shadow-[0_8px_20px_rgba(2,6,23,0.2)]">
            <div className="flex h-16 items-center px-4 md:px-6 gap-4 md:gap-6">

                {/* Mobile Toggle */}
                {isMobile && (
                    <Button variant="ghost" size="icon" onClick={toggleSidebar} className="lg:hidden text-muted-foreground hover:text-foreground" aria-label="Toggle Sidebar">
                        <Menu className="w-5 h-5" />
                    </Button>
                )}

                {/* Global Search - Command Center Style */}
                <div className="hidden md:flex flex-1 max-w-xl">
                    <div className="relative w-full group">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors duration-300" aria-hidden="true" />
                        <Input
                            aria-label="Global Search"
                            placeholder="Search resources, logs, or settings... (⌘K)"
                            className="pl-10 bg-surface-2/70 border-border/80 focus:bg-surface-2 h-10 rounded-xl shadow-none transition-all duration-300 text-sm placeholder:text-muted-foreground/70 text-foreground"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                        <div className="absolute right-2 top-1/2 -translate-y-1/2 hidden lg:flex items-center gap-1 bg-surface-0 px-1.5 py-0.5 rounded border border-border/70 text-[10px] font-mono transition-transform group-focus-within:scale-105" aria-hidden="true" style={{ opacity: 0.5 }}>
                            <span className="text-xs text-muted-foreground">⌘</span> <span className="text-muted-foreground">K</span>
                        </div>
                    </div>
                </div>

                {/* Right Actions */}
                <div className="ml-auto flex items-center gap-3">

                    {/* Time Range */}
                    <div className="hidden sm:block">
                        <TimeRangeSelector />
                    </div>

                    <div className="w-px h-6 bg-[rgba(255,255,255,0.1)] mx-1 hidden sm:block" aria-hidden="true" />

                    {/* Realtime connection indicator */}
                    <RealtimeStatusDot className="hidden sm:flex" />

                    <div className="w-px h-6 bg-[rgba(255,255,255,0.1)] mx-1 hidden sm:block" aria-hidden="true" />

                    {/* Notifications */}
                    <NotificationCenter />

                    {/* Settings Shortcut */}
                    <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-foreground hover:bg-surface-highlight/60 rounded-full" aria-label="Settings">
                        <Settings className="w-5 h-5" aria-hidden="true" />
                    </Button>

                    <div className="w-px h-6 bg-[rgba(255,255,255,0.1)] mx-1" aria-hidden="true" />

                    {/* NOC Mode Toggle */}
                    <Button
                        variant={isTheaterMode ? "default" : "ghost"}
                        size="icon"
                        onClick={toggleTheaterMode}
                        className={isTheaterMode
                            ? "bg-primary hover:bg-[rgba(6,182,212,0.9)] text-primary-foreground shadow-lg shadow-[rgba(6,182,212,0.3)]"
                            : "text-muted-foreground hover:text-primary hover:bg-[rgba(6,182,212,0.1)]"
                        }
                        title={isTheaterMode ? "Exit NOC Theater Mode" : "Enter NOC Theater Mode"}
                        aria-label={isTheaterMode ? "Exit NOC Theater Mode" : "Enter NOC Theater Mode"}
                    >
                        <Monitor className="w-5 h-5" aria-hidden="true" />
                    </Button>
                </div>
            </div>
        </header>
    );
}
