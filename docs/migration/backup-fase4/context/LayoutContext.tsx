// [2026-05-25] engineer@sistem.id
// CHANGE  : Replaced window resize polling behavior with matchMedia-based layout state and immediate localStorage restoration.
// REASON  : Reduce global layout work, remove delayed sidebar state updates, and preserve desktop collapse preference separately from mobile drawer state.
// IMPACT  : Sidebar collapse persistence, mobile drawer behavior, theater mode layout state.
// REF     : SIDEBAR-ENTERPRISE-NOC-2026-05-25

'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

interface LayoutContextType {
    isSidebarCollapsed: boolean;
    isMobile: boolean;
    isTheaterMode: boolean; // New: NOC Mode
    toggleSidebar: () => void;
    toggleTheaterMode: () => void;
    setSidebarCollapsed: (collapsed: boolean) => void;
    setTheaterMode: (enabled: boolean) => void;
}

const SIDEBAR_STORAGE_KEY = 'cniap_sidebar_collapsed';
const THEATER_STORAGE_KEY = 'cniap_theater_mode';
const DESKTOP_QUERY = '(min-width: 1024px)';

const LayoutContext = createContext<LayoutContextType | undefined>(undefined);

export function LayoutProvider({ children }: { children: React.ReactNode }) {
    const [isSidebarCollapsed, setSidebarCollapsedState] = useState(false);
    const [isMobile, setIsMobile] = useState(false);
    const [isTheaterMode, setTheaterModeState] = useState(false);

    // [2026-05-17] engineer@sistem.id
    // CHANGE  : Removed browser-level HTML5 Fullscreen API integrations and focused purely on CSS/Layout-level theater mode.
    // REASON  : User clarified that they want an in-window theater mode (hiding header/sidebar) without forcing actual full screen.
    // IMPACT  : LayoutContext.tsx core toggle logic
    // REF     : NOC-THEATER-MODE-CORRECTION
    useEffect(() => {
        const mediaQuery = window.matchMedia(DESKTOP_QUERY);

        const readSavedSidebar = () => localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';

        const syncLayoutState = () => {
            const mobile = !mediaQuery.matches;
            const savedTheater = localStorage.getItem(THEATER_STORAGE_KEY) === 'true';

            setIsMobile(mobile);
            setTheaterModeState(savedTheater);

            if (savedTheater || mobile) {
                setSidebarCollapsedState(true);
                return;
            }

            setSidebarCollapsedState(readSavedSidebar());
        };

        syncLayoutState();

        mediaQuery.addEventListener('change', syncLayoutState);

        return () => {
            mediaQuery.removeEventListener('change', syncLayoutState);
        };
    }, []);

    const toggleSidebar = useCallback(() => {
        setSidebarCollapsedState((prev) => {
            const newValue = !prev;
            if (!isMobile) {
                localStorage.setItem(SIDEBAR_STORAGE_KEY, String(newValue));
            }
            return newValue;
        });
    }, [isMobile]);

    const setTheaterMode = useCallback((enabled: boolean) => {
        setTheaterModeState(enabled);
        localStorage.setItem(THEATER_STORAGE_KEY, String(enabled));
        if (enabled) {
            setSidebarCollapsedState(true);
            localStorage.setItem(SIDEBAR_STORAGE_KEY, 'true');
        }
    }, []);

    const toggleTheaterMode = useCallback(() => {
        setTheaterModeState((prev) => {
            const newValue = !prev;
            localStorage.setItem(THEATER_STORAGE_KEY, String(newValue));
            if (newValue) {
                setSidebarCollapsedState(true);
                localStorage.setItem(SIDEBAR_STORAGE_KEY, 'true');
            }
            return newValue;
        });
    }, []);

    const setSidebarCollapsed = useCallback((collapsed: boolean) => {
        setSidebarCollapsedState(collapsed);
        localStorage.setItem(SIDEBAR_STORAGE_KEY, String(collapsed));
    }, []);

    const value = useMemo(() => ({
        isSidebarCollapsed,
        isMobile,
        isTheaterMode,
        toggleSidebar,
        toggleTheaterMode,
        setSidebarCollapsed,
        setTheaterMode,
    }), [
        isSidebarCollapsed,
        isMobile,
        isTheaterMode,
        toggleSidebar,
        toggleTheaterMode,
        setSidebarCollapsed,
        setTheaterMode,
    ]);

    return (
        <LayoutContext.Provider value={value}>
            {children}
        </LayoutContext.Provider>
    );
}

export function useLayout() {
    const context = useContext(LayoutContext);
    if (context === undefined) {
        throw new Error('useLayout must be used within a LayoutProvider');
    }
    return context;
}
