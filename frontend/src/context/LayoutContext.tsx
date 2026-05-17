'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';

interface LayoutContextType {
    isSidebarCollapsed: boolean;
    isMobile: boolean;
    isTheaterMode: boolean; // New: NOC Mode
    toggleSidebar: () => void;
    toggleTheaterMode: () => void;
    setSidebarCollapsed: (collapsed: boolean) => void;
    setTheaterMode: (enabled: boolean) => void;
}

const LayoutContext = createContext<LayoutContextType | undefined>(undefined);

export function LayoutProvider({ children }: { children: React.ReactNode }) {
    const [isSidebarCollapsed, setSidebarCollapsedState] = useState(false);
    const [isMobile, setIsMobile] = useState(false);
    const [isTheaterMode, setTheaterMode] = useState(false);

    // [2026-05-17] engineer@sistem.id
    // CHANGE  : Removed browser-level HTML5 Fullscreen API integrations and focused purely on CSS/Layout-level theater mode.
    // REASON  : User clarified that they want an in-window theater mode (hiding header/sidebar) without forcing actual full screen.
    // IMPACT  : LayoutContext.tsx core toggle logic
    // REF     : NOC-THEATER-MODE-CORRECTION
    useEffect(() => {
        const handleResize = () => {
            const mobile = window.innerWidth < 1024;
            setIsMobile(mobile);
            if (mobile) {
                setSidebarCollapsedState(true);
            }
        };

        // Initialize on mount
        handleResize();

        // Persist and restore sidebar collapse state
        const savedSidebar = localStorage.getItem('cniap_sidebar_collapsed');
        if (savedSidebar !== null) {
            setTimeout(() => setSidebarCollapsedState(savedSidebar === 'true'), 0);
        } else {
            const mobile = window.innerWidth < 1024;
            if (mobile) {
                setTimeout(() => setSidebarCollapsedState(true), 0);
            }
        }

        // Restore theater mode
        const savedTheater = localStorage.getItem('cniap_theater_mode') === 'true';
        if (savedTheater) {
            setTimeout(() => setTheaterMode(true), 0);
        }

        window.addEventListener('resize', handleResize);

        return () => {
            window.removeEventListener('resize', handleResize);
        };
    }, []);

    const toggleSidebar = () => {
        setSidebarCollapsedState((prev) => {
            const newValue = !prev;
            localStorage.setItem('cniap_sidebar_collapsed', String(newValue));
            return newValue;
        });
    };

    const toggleTheaterMode = () => {
        setTheaterMode((prev) => {
            const newValue = !prev;
            localStorage.setItem('cniap_theater_mode', String(newValue));
            if (newValue) {
                setSidebarCollapsedState(true);
                localStorage.setItem('cniap_sidebar_collapsed', 'true');
            }
            return newValue;
        });
    };

    const setTheaterModePublic = (enabled: boolean) => {
        setTheaterMode(enabled);
        localStorage.setItem('cniap_theater_mode', String(enabled));
        if (enabled) {
            setSidebarCollapsedState(true);
            localStorage.setItem('cniap_sidebar_collapsed', 'true');
        }
    };

    const setSidebarCollapsed = (collapsed: boolean) => {
        setSidebarCollapsedState(collapsed);
        localStorage.setItem('cniap_sidebar_collapsed', String(collapsed));
    };

    return (
        <LayoutContext.Provider value={{
            isSidebarCollapsed,
            isMobile,
            isTheaterMode,
            toggleSidebar,
            toggleTheaterMode,
            setSidebarCollapsed,
            setTheaterMode: setTheaterModePublic
        }}>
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
