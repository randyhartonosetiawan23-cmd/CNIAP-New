// [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Use the neutral enterprise selection treatment for shared tabs.
// REASON  : Generic tab selection inherited the blue primary token even when no telemetry meaning was present.
// IMPACT  : Tab presentation and keyboard focus only; tab state, ARIA roles, and navigation remain unchanged.
// REF     : UI-UX-NAS-BASELINE-2026-09-18

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Normalize shared tab surfaces and keyboard focus treatment.
// REASON  : Tabs retained legacy surfaces and transition-all despite the shared enterprise contract.
// IMPACT  : Shared tabs only; tab state, ARIA roles, and navigation remain unchanged.
// REF     : UI-CONSISTENCY-AUDIT-2026-09-17

'use client';

// [2026-05-17] engineer@sistem.id
// CHANGE : Overhauled Tabs.tsx with controlled/uncontrolled state, standard ARIA accessibility roles, and anti-jitter layout borders.
// REASON : Prevent vertical jitter/layout shifts on tab switch and enable accessibility standard WAI-ARIA compliance.
// IMPACT : UI Tabs component used in policy editors and profile screens.
// REF : NOC-TABS-ACCESSIBILITY-OPTIMIZATION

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
 className="inline-flex p-0.5 rounded-none border border-border bg-surface-1"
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
 "relative px-4 py-2 text-xs font-semibold tracking-tight rounded-none select-none outline-none border-b-2 transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
 isSelected 
  ? "text-foreground bg-surface-highlight border-border-strong"
 : "text-muted-foreground border-transparent hover:text-foreground hover:bg-surface-highlight"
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
