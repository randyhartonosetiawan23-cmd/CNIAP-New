"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

// 2 Premium Theme Variants (Synced with globals.css)
export type Theme = "midnight" | "dawn";

export const THEMES: {
  id: Theme;
  name: string;
  type: "dark" | "light";
  icon: string;
  description: string;
  colors: { bg: string; accent: string };
}[] = [
    { id: "midnight", name: "Midnight Premium", type: "dark", icon: "🌙", description: "Deep navy & electric blue", colors: { bg: "#020617", accent: "#0ea5e9" } },
    { id: "dawn", name: "Dawn Professional", type: "light", icon: "☀️", description: "Clean white & corporate blue", colors: { bg: "#ffffff", accent: "#2563eb" } },
  ];

interface ThemeContextType {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  cycleTheme: () => void;
  isDark: boolean;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

// Helper to get initial theme (runs once during initialization)
function getInitialTheme(): Theme {
  if (typeof window === "undefined") return "midnight";

  // [OPTIMIZATION] Force Midnight as default for consistency with Login Page
  // We prefer 'midnight' unless the user explicitly chose 'dawn' recently.
  // Legacy themes (slate, mint, etc.) will reset to midnight.
  const saved = localStorage.getItem("campus-nms-theme");

  if (saved === "dawn") return "dawn";

  return "midnight";
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // Use lazy initialization to avoid setState in effect
  const [theme, setThemeState] = useState<Theme>(getInitialTheme);

  // Use ref to track if we're on client side
  const isBrowser = typeof window !== "undefined";
  const [mounted, setMounted] = useState(isBrowser);

  // If not mounted yet, trigger mount on client
  useEffect(() => {
    if (!mounted) {
      setMounted(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Apply theme to DOM (external system sync)
  useEffect(() => {
    if (!mounted) return;

    // Remove all theme classes
    THEMES.forEach((t) => document.documentElement.classList.remove(t.id));
    // Add current theme class
    document.documentElement.classList.add(theme);

    // Set dark/light mode for Tailwind
    const themeObj = THEMES.find(t => t.id === theme);
    if (themeObj?.type === "light") {
      document.documentElement.classList.remove("dark");
      document.documentElement.classList.add("light");
    } else {
      document.documentElement.classList.remove("light");
      document.documentElement.classList.add("dark");
    }
    localStorage.setItem("campus-nms-theme", theme);
  }, [theme, mounted]);

  const setTheme = useCallback((newTheme: Theme) => {
    setThemeState(newTheme);
  }, []);

  const cycleTheme = useCallback(() => {
    setThemeState((current) => {
      const currentIndex = THEMES.findIndex((t) => t.id === current);
      const nextIndex = (currentIndex + 1) % THEMES.length;
      return THEMES[nextIndex].id;
    });
  }, []);

  const themeObj = THEMES.find(t => t.id === theme);
  const isDark = themeObj?.type === "dark" || themeObj === undefined;

  const value = useMemo(
    () => ({ theme, setTheme, cycleTheme, isDark }),
    [theme, setTheme, cycleTheme, isDark]
  );

  if (!mounted) {
    return <>{children}</>;
  }

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
}
