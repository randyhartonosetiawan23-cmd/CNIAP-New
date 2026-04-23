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
        <header className="sticky top-0 z-30 w-full border-b border-white/5 bg-[#020617]/80 backdrop-blur-xl">
            <div className="flex h-16 items-center px-6 gap-6">

                {/* Mobile Toggle */}
                {isMobile && (
                    <Button variant="ghost" size="icon" onClick={toggleSidebar} className="lg:hidden text-slate-400 hover:text-white" aria-label="Toggle Sidebar">
                        <Menu className="w-5 h-5" />
                    </Button>
                )}

                {/* Global Search - Command Center Style */}
                <div className="hidden md:flex flex-1 max-w-xl">
                    <div className="relative w-full group">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 group-focus-within:text-cyan-400 transition-colors duration-300" aria-hidden="true" />
                        <Input
                            aria-label="Global Search"
                            placeholder="Search resources, logs, or settings... (⌘K)"
                            className="pl-10 bg-white/5 border-transparent focus:bg-white/10 focus:border-cyan-500/30 focus:ring-1 focus:ring-cyan-500/20 h-10 rounded-xl shadow-none transition-all duration-300 text-sm placeholder:text-slate-600 text-slate-200 hover:bg-white/[0.07]"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                        <div className="absolute right-2 top-1/2 -translate-y-1/2 hidden lg:flex items-center gap-1 opacity-40 bg-[#020617] px-1.5 py-0.5 rounded border border-white/10 text-[10px] font-mono group-focus-within:opacity-100 transition-opacity" aria-hidden="true">
                            <span className="text-xs text-slate-400">⌘</span> <span className="text-slate-400">K</span>
                        </div>
                    </div>
                </div>

                {/* Right Actions */}
                <div className="ml-auto flex items-center gap-3">

                    {/* Time Range */}
                    <div className="hidden sm:block">
                        <TimeRangeSelector />
                    </div>

                    <div className="w-px h-6 bg-white/10 mx-1 hidden sm:block" aria-hidden="true" />

                    {/* Realtime connection indicator */}
                    <RealtimeStatusDot className="hidden sm:flex" />

                    <div className="w-px h-6 bg-white/10 mx-1 hidden sm:block" aria-hidden="true" />

                    {/* Notifications */}
                    <NotificationCenter />

                    {/* Settings Shortcut */}
                    <Button variant="ghost" size="icon" className="text-slate-400 hover:text-white hover:bg-white/5 rounded-full" aria-label="Settings">
                        <Settings className="w-5 h-5" aria-hidden="true" />
                    </Button>

                    <div className="w-px h-6 bg-white/10 mx-1" aria-hidden="true" />

                    {/* NOC Mode Toggle */}
                    <Button
                        variant={isTheaterMode ? "default" : "ghost"}
                        size="icon"
                        onClick={toggleTheaterMode}
                        className={isTheaterMode
                            ? "bg-cyan-500 hover:bg-cyan-600 text-white shadow-lg shadow-cyan-900/20"
                            : "text-slate-400 hover:text-cyan-400 hover:bg-cyan-500/10"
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
