'use client';

// [2026-05-17] engineer@sistem.id
// CHANGE  : Overhauled Tabs.tsx with controlled/uncontrolled state, standard ARIA accessibility roles, and anti-jitter layout borders.
// REASON  : Prevent vertical jitter/layout shifts on tab switch and enable accessibility standard WAI-ARIA compliance.
// IMPACT  : UI Tabs component used in policy editors and profile screens.
// REF     : NOC-TABS-ACCESSIBILITY-OPTIMIZATION

import React, { useState } from 'react';
import { cn } from "@/lib/utils";

// =============================================================================
// TYPES
// =============================================================================

export interface Tab {
    id: string;
    label: string;
    icon?: React.ReactNode;
    badge?: number;
}

export interface TabsProps {
    tabs: Tab[];
    value?: string;
    onValueChange?: (value: string) => void;
    defaultTab?: string;
    onChange?: (tabId: string) => void;
    className?: string;
}

export interface TabPanelProps {
    children: React.ReactNode;
    value: string;
    activeTab: string;
    className?: string;
}

// =============================================================================
// TABS COMPONENT
// =============================================================================

/**
 * Tabs Component.
 *
 * Segmented control style tabs with stable pure CSS selection indicator.
 * Supports both controlled and uncontrolled states with zero-jitter border math.
 */
export function Tabs({ tabs, value, onValueChange, defaultTab, onChange, className = '' }: TabsProps) {
    const [localActiveTab, setLocalActiveTab] = useState(defaultTab || tabs[0]?.id || '');

    const isControlled = value !== undefined;
    const activeTab = isControlled ? value : localActiveTab;

    const handleTabChange = (tabId: string) => {
        if (!isControlled) {
            setLocalActiveTab(tabId);
        }
        onValueChange?.(tabId);
        onChange?.(tabId);
    };

    return (
        <div className={cn("flex", className)}>
            <div
                role="tablist"
                aria-label="Navigation Tabs"
                className="inline-flex p-0.5 rounded-none border bg-zinc-950/40 border-zinc-800"
            >
                {tabs.map((tab) => {
                    const isSelected = activeTab === tab.id;
                    return (
                        <button
                            key={tab.id}
                            id={`tab-${tab.id}`}
                            type="button"
                            role="tab"
                            aria-selected={isSelected}
                            aria-controls={`panel-${tab.id}`}
                            onClick={() => handleTabChange(tab.id)}
                            className={cn(
                                "relative px-4 py-2 text-xs font-bold tracking-tight rounded-none select-none outline-none border-b-2 transition-all duration-150",
                                isSelected 
                                    ? "text-primary bg-primary/10 border-primary" 
                                    : "text-zinc-500 border-transparent hover:text-zinc-300 hover:bg-zinc-900/10"
                            )}
                        >
                            <span className="relative z-10 flex items-center gap-2">
                                {tab.icon}
                                {tab.label}
                                {tab.badge !== undefined && tab.badge > 0 && (
                                    <span
                                        className="px-1.5 py-0.5 text-[9px] font-bold rounded-none bg-primary text-primary-foreground"
                                    >
                                        {tab.badge > 99 ? '99+' : tab.badge}
                                    </span>
                                )}
                            </span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

// =============================================================================
// TAB PANEL COMPONENT
// =============================================================================

export function TabPanel({ children, value, activeTab, className }: TabPanelProps) {
    const isSelected = value === activeTab;
    if (!isSelected) return null;
    return (
        <div 
            id={`panel-${value}`}
            role="tabpanel"
            aria-labelledby={`tab-${value}`}
            className={cn("w-full h-full focus-visible:outline-none", className)}
            tabIndex={0}
        >
            {children}
        </div>
    );
}

// =============================================================================
// HOOK FOR CONTROLLED TABS
// =============================================================================

export function useTabs(defaultTab: string) {
    const [activeTab, setActiveTab] = useState(defaultTab);
    return { activeTab, setActiveTab };
}
