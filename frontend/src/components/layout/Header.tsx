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

// Removed unused cn import

export default function Header() {
    const { isMobile, toggleSidebar, isTheaterMode, toggleTheaterMode } = useLayout();
    const [searchQuery, setSearchQuery] = useState("");

    return (
        <header className="sticky top-0 z-30 w-full border-b border-[#1f2230] bg-[#111318]/95 backdrop-blur-md">
            <div className="max-w-[1600px] mx-auto flex h-12 items-center px-4 md:px-6 lg:px-8 gap-4">

                {/* Mobile Toggle */}
                {isMobile && (
                    <Button variant="ghost" size="icon" onClick={toggleSidebar} className="lg:hidden text-zinc-500 hover:text-zinc-200" aria-label="Toggle Sidebar">
                        <Menu className="w-4 h-4" />
                    </Button>
                )}

                {/* Global Search - Industrial Command Style */}
                <div className="hidden md:flex flex-1 max-w-lg">
                    <div className="relative w-full group">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-500 group-focus-within:text-blue-500 transition-colors duration-200" aria-hidden="true" />
                        <Input
                            aria-label="Global Search"
                            placeholder="Search resources, logs, or settings... (⌘K)"
                            className="pl-9 pr-12 bg-[#0a0b0e] border-[#1f2230] focus:border-blue-500/50 h-8 rounded-md shadow-none transition-all duration-200 text-xs placeholder:text-zinc-600 text-zinc-200"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                        <div className="absolute right-2 top-1/2 -translate-y-1/2 hidden lg:flex items-center gap-1 bg-[#111318] px-1 py-0.5 rounded border border-[#1f2230] text-[9px] font-mono text-zinc-600 select-none pointer-events-none" aria-hidden="true">
                            <span>⌘</span><span>K</span>
                        </div>
                    </div>
                </div>

                {/* Right Actions - Ops Center Console */}
                <div className="ml-auto flex items-center gap-2">

                    {/* Time Range Selector Wrapper */}
                    <div className="hidden sm:block">
                        <TimeRangeSelector />
                    </div>

                    <div className="w-px h-4 bg-[#1f2230] mx-1 hidden sm:block" aria-hidden="true" />

                    {/* Realtime connection indicator */}
                    <RealtimeStatusDot className="hidden lg:flex" />

                    <div className="w-px h-4 bg-[#1f2230] mx-1 hidden lg:block" aria-hidden="true" />

                    {/* Notifications */}
                    <NotificationCenter />

                    {/* Settings Shortcut */}
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.05] rounded-md transition-colors" aria-label="Settings">
                        <Settings className="w-4 h-4" aria-hidden="true" />
                    </Button>

                    <div className="w-px h-4 bg-[#1f2230] mx-1" aria-hidden="true" />

                    {/* NOC Mode Toggle */}
                    <button
                        onClick={toggleTheaterMode}
                        className={cn(
                            "h-8 w-8 flex items-center justify-center rounded-md transition-all duration-200",
                            isTheaterMode 
                                ? "bg-blue-600 text-white shadow-[0_0_15px_rgba(37,99,235,0.3)]" 
                                : "text-zinc-500 hover:text-blue-400 hover:bg-blue-500/10"
                        )}
                        title={isTheaterMode ? "Exit Theater Mode" : "Enter Theater Mode"}
                        aria-label={isTheaterMode ? "Exit Theater Mode" : "Enter Theater Mode"}
                    >
                        <Monitor className="w-4 h-4" aria-hidden="true" />
                    </button>
                </div>
            </div>
        </header>
    );
}
