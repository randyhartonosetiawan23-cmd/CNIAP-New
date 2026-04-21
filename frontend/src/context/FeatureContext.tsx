'use client';

import type { ReactNode } from 'react';
import React, { createContext, useContext, useState, useEffect } from 'react';
import type { FeatureFlag} from '@/config/features';
import { DEFAULT_FEATURES } from '@/config/features';

interface FeatureContextType {
    features: Record<FeatureFlag, boolean>;
    isEnabled: (flag: FeatureFlag) => boolean;
    setFeature: (flag: FeatureFlag, value: boolean) => void;
    resetFeatures: () => void;
}

const FeatureContext = createContext<FeatureContextType | undefined>(undefined);

export function FeatureProvider({ children }: { children: ReactNode }) {
    const [features, setFeatures] = useState<Record<FeatureFlag, boolean>>(() => {
        if (typeof window === 'undefined') {
            return DEFAULT_FEATURES;
        }
        try {
            const stored = localStorage.getItem('feature_flags');
            if (!stored) {
                return DEFAULT_FEATURES;
            }
            const parsed = JSON.parse(stored) as Partial<Record<FeatureFlag, boolean>>;
            return { ...DEFAULT_FEATURES, ...parsed };
        } catch (e) {
            console.error('Failed to load feature flags', e);
            return DEFAULT_FEATURES;
        }
    });

    // Save to localStorage on change
    useEffect(() => {
        if (typeof window !== 'undefined') {
            localStorage.setItem('feature_flags', JSON.stringify(features));
        }
    }, [features]);

    const isEnabled = (flag: FeatureFlag) => {
        return features[flag] ?? false;
    };

    const setFeature = (flag: FeatureFlag, value: boolean) => {
        setFeatures((prev) => ({ ...prev, [flag]: value }));
    };

    const resetFeatures = () => {
        setFeatures(DEFAULT_FEATURES);
    };

    return (
        <FeatureContext.Provider value={{ features, isEnabled, setFeature, resetFeatures }}>
            {children}
        </FeatureContext.Provider>
    );
}

export function useFeatures() {
    const context = useContext(FeatureContext);
    if (context === undefined) {
        throw new Error('useFeatures must be used within a FeatureProvider');
    }
    return context;
}
