"use client";

import { GlobalContextBar } from "@/components/ui/GlobalContextBar";
import { NotificationCenter } from "@/components/ui/NotificationCenter";
import { useLayout } from "@/context/LayoutContext";
import { TimeRangeSelector } from "@/context/TimeRangeContext";
import { Command, Menu, Search } from "lucide-react";
import { useState } from "react";

export default function Header() {
    const { isMobile, toggleSidebar } = useLayout();
    const [searchQuery, setSearchQuery] = useState("");

    return (
        <>
            {/* Global Context Bar - Enterprise Status Overview */}
            <GlobalContextBar className="hidden lg:block" />

            <header className="sticky top-0 z-20 w-full backdrop-blur-xl bg-(--color-background)/80 border-b border-(--color-border) mb-6 transition-colors duration-300">
                <div className="flex h-14 items-center justify-between px-4 md:px-6">
                    {/* Mobile Menu Toggle */}
                    {isMobile && (
                        <button
                            onClick={toggleSidebar}
                            className="mr-3 p-2 text-gray-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors"
                            aria-label="Toggle menu"
                        >
                            <Menu className="w-5 h-5" />
                        </button>
                    )}

                    {/* Search Bar - Enterprise Global Search */}
                    <div className="flex-1 max-w-xl">
                        <div className="relative group">
                            <Search
                                className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 transition-colors group-focus-within:text-(--color-primary) text-gray-500"
                            />
                            <input
                                type="text"
                                placeholder="Search users, devices, policies, sessions... (⌘K)"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="w-full h-9 pl-10 pr-16 rounded-lg text-sm border bg-white/3 transition-all outline-none focus:ring-2 focus:ring-(--color-primary)/30 focus:bg-white/6 border-white/10 text-(--color-foreground) placeholder:text-gray-500"
                            />
                            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1 opacity-50 px-1.5 py-0.5 rounded border border-white/10 bg-black/30">
                                <Command className="w-3 h-3" />
                                <span className="text-[10px] font-mono font-medium">K</span>
                            </div>
                        </div>
                    </div>

                    {/* Right Actions */}
                    <div className="flex items-center gap-2 ml-4">
                        {/* Environment Indicator - Compact for Mobile */}
                        <div className="hidden md:flex lg:hidden items-center gap-1.5 px-2.5 py-1 rounded-md border border-emerald-500/20 bg-emerald-500/10">
                            <span className="relative flex h-1.5 w-1.5">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500" />
                            </span>
                            <span className="text-[10px] font-bold text-emerald-400 tracking-wider">PROD</span>
                        </div>

                        <div className="hidden sm:block h-5 w-px bg-white/10" />

                        {/* Time Range Selector */}
                        <TimeRangeSelector />

                        {/* Notifications - Enterprise Component */}
                        <NotificationCenter />
                    </div>
                </div>
            </header>
        </>
    );
}
