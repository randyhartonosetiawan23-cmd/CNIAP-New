'use client';

import { motion } from 'framer-motion';
import React, { useState } from 'react';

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
                className="inline-flex p-1 rounded-xl border"
                style={{
                    backgroundColor: 'var(--color-background-secondary)',
                    borderColor: 'var(--color-border)',
                }}
            >
                {tabs.map((tab) => (
                    <button
                        key={tab.id}
                        onClick={() => handleTabChange(tab.id)}
                        className="relative px-4 py-2 text-sm font-medium transition-colors rounded-lg"
                        style={{
                            color: activeTab === tab.id ? 'var(--color-primary)' : 'var(--color-foreground-muted)',
                        }}
                    >
                        {activeTab === tab.id && (
                            <motion.div
                                layoutId="activeTab"
                                className="absolute inset-0 rounded-lg"
                                style={{
                                    backgroundColor: 'var(--color-primary-glow)',
                                    border: '1px solid var(--color-primary)',
                                }}
                                transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                            />
                        )}
                        <span className="relative z-10 flex items-center gap-2">
                            {tab.icon}
                            {tab.label}
                            {tab.badge !== undefined && tab.badge > 0 && (
                                <span
                                    className="px-1.5 py-0.5 text-[10px] font-bold rounded-full"
                                    style={{
                                        backgroundColor: 'var(--color-primary)',
                                        color: 'white',
                                    }}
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
