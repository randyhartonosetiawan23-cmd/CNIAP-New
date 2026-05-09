'use client';

import { motion } from 'framer-motion';
import React, { useState } from 'react';
import { cn } from "@/lib/utils";

// =============================================================================
// TYPES
// =============================================================================

interface Tab {
    id: string;
    label: string;
    icon?: React.ReactNode;
    badge?: number;
}

interface TabsProps {
    tabs: Tab[];
    defaultTab?: string;
    onChange?: (tabId: string) => void;
    className?: string;
}

interface TabPanelProps {
    children: React.ReactNode;
    value: string;
    activeTab: string;
}

// =============================================================================
// TABS COMPONENT
// =============================================================================

/**
 * Tabs Component.
 *
 * Segmented control style tabs with animated slider.
 */
export function Tabs({ tabs, defaultTab, onChange, className = '' }: TabsProps) {
    const [activeTab, setActiveTab] = useState(defaultTab || tabs[0]?.id || '');

    const handleTabChange = (tabId: string) => {
        setActiveTab(tabId);
        onChange?.(tabId);
    };

    return (
        <div className={`flex ${className}`}>
            <div
                className="inline-flex p-1 rounded-none border bg-surface-2 border-border"
            >
                {tabs.map((tab) => (
                    <button
                        key={tab.id}
                        onClick={() => handleTabChange(tab.id)}
                        className={cn(
                            "relative px-4 py-2 text-xs font-bold tracking-tight transition-all rounded-none uppercase select-none focus-ring",
                            activeTab === tab.id ? "text-primary" : "text-foreground-muted hover:text-foreground-secondary"
                        )}
                    >
                        {activeTab === tab.id && (
                            <motion.div
                                layoutId="activeTab"
                                className="absolute inset-0 rounded-none bg-primary/10 border-b-2 border-primary"
                                transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                            />
                        )}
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
                ))}
            </div>
        </div>
    );
}

// =============================================================================
// TAB PANEL COMPONENT
// =============================================================================

export function TabPanel({ children, value, activeTab }: TabPanelProps) {
    if (value !== activeTab) return null;

    return (
        <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
        >
            {children}
        </motion.div>
    );
}

// =============================================================================
// HOOK FOR CONTROLLED TABS
// =============================================================================

export function useTabs(defaultTab: string) {
    const [activeTab, setActiveTab] = useState(defaultTab);
    return { activeTab, setActiveTab };
}
