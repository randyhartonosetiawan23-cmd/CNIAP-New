"use client";

import { Check, Palette } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { GlassCard } from './GlassCard';
import { Badge } from './badge';

type Theme = 'midnight' | 'dawn' | 'bio-digital' | 'abyss' | 'slate';

interface ThemeOption {
    id: Theme;
    name: string;
    description: string;
    preview: {
        bg: string;
        primary: string;
        accent: string;
    };
}

const THEMES: ThemeOption[] = [
    {
        id: 'midnight',
        name: 'Midnight',
        description: 'Cyber Authority - Deep Navy & Cyan (Default)',
        preview: {
            bg: '#020617',
            primary: '#06b6d4',
            accent: '#3b82f6',
        },
    },
    {
        id: 'bio-digital',
        name: 'Bio-Digital',
        description: 'Neuro-Link - Deep Navy & Sky Blue Glow',
        preview: {
            bg: '#0a0e17',
            primary: '#0ea5e9',
            accent: '#6366f1',
        },
    },
    {
        id: 'abyss',
        name: 'Abyss',
        description: 'Classic Admin - Neutral Grey & Blue',
        preview: {
            bg: '#111827',
            primary: '#3b82f6',
            accent: '#6366f1',
        },
    },
    {
        id: 'dawn',
        name: 'Dawn',
        description: 'Executive Paper - Warm White & Orange',
        preview: {
            bg: '#fff7ed',
            primary: '#ea580c',
            accent: '#f59e0b',
        },
    },
    {
        id: 'slate',
        name: 'Slate',
        description: 'Clean SaaS - Pure White & Indigo',
        preview: {
            bg: '#f8fafc',
            primary: '#4f46e5',
            accent: '#0ea5e9',
        },
    },
];

export function ThemeSwitcher() {
    const [currentTheme, setCurrentTheme] = useState<Theme>(() => {
        // Initialize from localStorage if available (SSR-safe)
        if (typeof window !== 'undefined') {
            const saved = localStorage.getItem('cniap-theme') as Theme;
            if (saved && THEMES.some(t => t.id === saved)) {
                return saved;
            }
        }
        return 'midnight';
    });
    const [isOpen, setIsOpen] = useState(false);

    const applyTheme = useCallback((theme: Theme) => {
        // Apply theme class to root element
        document.documentElement.className = theme;
        setCurrentTheme(theme);
        localStorage.setItem('cniap-theme', theme);
    }, []);

    // Apply theme on mount (only DOM manipulation, no setState)
    useEffect(() => {
        document.documentElement.className = currentTheme;
    }, [currentTheme]);

    const handleThemeChange = (theme: Theme) => {
        applyTheme(theme);
        setIsOpen(false);
    };

    const currentThemeData = THEMES.find(t => t.id === currentTheme) || THEMES[0];

    return (
        <div className="relative">
            {/* Theme Button */}
            <button
                onClick={() => setIsOpen(!isOpen)}
                className="flex items-center gap-2 px-3 py-2 rounded-lg bg-surface/50 hover:bg-surface-highlight border border-border transition-all hover:scale-105"
                aria-label="Switch theme"
            >
                <Palette className="h-4 w-4 text-primary" />
                <span className="text-sm font-medium hidden sm:inline">{currentThemeData.name}</span>
            </button>

            {/* Theme Selector Dropdown */}
            {isOpen && (
                <>
                    {/* Backdrop */}
                    <div
                        className="fixed inset-0 z-40"
                        onClick={() => setIsOpen(false)}
                    />

                    {/* Dropdown */}
                    <GlassCard className="absolute right-0 top-full mt-2 w-80 sm:w-96 z-50 p-4 animate-scale-in">
                        <div className="space-y-3">
                            <div className="flex items-center gap-2 mb-4">
                                <Palette className="h-5 w-5 text-primary" />
                                <h3 className="font-semibold text-white">Select Theme</h3>
                            </div>

                            {THEMES.map((theme) => {
                                const isActive = theme.id === currentTheme;

                                return (
                                    <button
                                        key={theme.id}
                                        onClick={() => handleThemeChange(theme.id)}
                                        className={`w-full p-3 rounded-lg border-2 transition-all text-left ${isActive
                                            ? 'border-primary bg-primary/10'
                                            : 'border-border hover:border-primary/50 bg-surface/30'
                                            }`}
                                    >
                                        <div className="flex items-center justify-between mb-2">
                                            <div className="flex items-center gap-2">
                                                <span className="font-medium text-white">{theme.name}</span>
                                                {isActive && (
                                                    <Check className="h-4 w-4 text-primary" />
                                                )}
                                                {theme.id === 'midnight' && (
                                                    <Badge variant="info" className="text-xs">Default</Badge>
                                                )}
                                            </div>
                                        </div>

                                        <p className="text-xs text-foreground-muted mb-3">
                                            {theme.description}
                                        </p>

                                        {/* Color Preview */}
                                        <div className="flex gap-2">
                                            <div
                                                className="w-12 h-6 rounded border border-white/20"
                                                style={{ backgroundColor: theme.preview.bg }}
                                                title="Background"
                                            />
                                            <div
                                                className="w-12 h-6 rounded border border-white/20"
                                                style={{ backgroundColor: theme.preview.primary }}
                                                title="Primary"
                                            />
                                            <div
                                                className="w-12 h-6 rounded border border-white/20"
                                                style={{ backgroundColor: theme.preview.accent }}
                                                title="Accent"
                                            />
                                        </div>
                                    </button>
                                );
                            })}
                        </div>

                        <div className="mt-4 pt-3 border-t border-border">
                            <p className="text-xs text-foreground-muted">
                                Theme preference is saved to your browser
                            </p>
                        </div>
                    </GlassCard>
                </>
            )}
        </div>
    );
}
