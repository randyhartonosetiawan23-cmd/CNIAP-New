"use client";

import { useLayout } from "@/context/LayoutContext";
import { TimeRangeSelector } from "@/context/TimeRangeContext";
import { NotificationCenter } from "@/components/ui/NotificationCenter";
import { Command, Search } from "lucide-react";
import { useState } from "react";

export default function Header() {
    const { isMobile, toggleSidebar } = useLayout();
    const [searchQuery, setSearchQuery] = useState("");

    return (
        <header className="sticky top-0 z-20 w-full backdrop-blur-xl bg-[var(--color-background)]/60 border-b border-[var(--color-border)] mb-6 transition-colors duration-300">
            <div className="flex h-16 items-center justify-between px-4 md:px-8">
                {/* Mobile Menu Toggle */}
                {isMobile && (
                    <button
                        onClick={toggleSidebar}
                        className="mr-4 p-2 text-gray-400 hover:text-white rounded-lg hover:bg-white/10"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="4" x2="20" y1="12" y2="12" /><line x1="4" x2="20" y1="6" y2="6" /><line x1="4" x2="20" y1="18" y2="18" /></svg>
                    </button>
                )}

                {/* Search Bar */}
                <div className="flex-1 max-w-xl mx-4">
                    <div className="relative group">
                        <Search
                            className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 transition-colors group-focus-within:text-[var(--color-primary)] text-muted-foreground"
                        />
                        <input
                            type="text"
                            placeholder="Global Search (Press ⌘K)"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full h-10 pl-10 pr-12 rounded-xl text-sm border bg-white/5 transition-all outline-none focus:ring-2 focus:ring-[var(--color-primary)]/20 focus:bg-white/10 border-[var(--color-border)] text-[var(--color-foreground)] placeholder:text-[var(--color-foreground-muted)]"
                        />
                        <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1 opacity-40 px-1.5 py-0.5 rounded border border-white/10 bg-black/20">
                            <Command className="w-3 h-3" />
                            <span className="text-[10px] font-mono">K</span>
                        </div>
                    </div>
                </div>

                {/* Right Actions */}
                <div className="flex items-center gap-3">
                    {/* Environment Indicator (Enterprise Requirement) */}
                    <div className="hidden xl:flex items-center gap-2 px-3 py-1.5 rounded-lg border border-emerald-500/20 bg-emerald-500/10 shadow-[0_0_10px_rgba(16,185,129,0.1)]">
                        <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                        <span className="text-xs font-bold text-emerald-400 tracking-wider">PROD</span>
                    </div>

                    <div className="h-6 w-px bg-white/10 mx-1" />

                    {/* Time Range Selector */}
                    <TimeRangeSelector />

                    {/* Notifications - Enterprise Component */}
                    <NotificationCenter />
                </div>
            </div>
        </header>
    );
}

