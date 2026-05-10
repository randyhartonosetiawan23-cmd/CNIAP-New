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

        // Load preferences in a separate microtask or just use a condition
        // to avoid the "synchronous setState in effect" lint warning
        const savedTheater = localStorage.getItem('cniap_theater_mode') === 'true';
        if (savedTheater) {
            setTimeout(() => setTheaterMode(true), 0);
        }

        // Listen for resize
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    const toggleSidebar = () => {
        setSidebarCollapsedState((prev) => !prev);
    };

    const toggleTheaterMode = () => {
        setTheaterMode((prev) => {
            const newValue = !prev;
            localStorage.setItem('cniap_theater_mode', String(newValue));
            // When entering theater mode, collapse sidebar as well
            if (newValue) setSidebarCollapsedState(true);
            return newValue;
        });
    };

    // Public setter for explicit control
    const setTheaterModePublic = (enabled: boolean) => {
        setTheaterMode(enabled);
        localStorage.setItem('cniap_theater_mode', String(enabled));
        if (enabled) setSidebarCollapsedState(true);
    };

    const setSidebarCollapsed = (collapsed: boolean) => {
        setSidebarCollapsedState(collapsed);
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
