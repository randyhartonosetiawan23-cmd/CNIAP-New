import { useState, useCallback } from 'react';
import type { DataSemanticProps } from '@/types/widget-enterprise';

type ScopeType = DataSemanticProps['scope']['type'];

// Helper to compute range from preset
const getRangeFromPreset = (preset: DataSemanticProps['timeContext']['preset']) => {
    const now = new Date();
    const to = now.toISOString();
    let from = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString(); // Default 24h

    if (preset === '5m') from = new Date(now.getTime() - 5 * 60 * 1000).toISOString();
    if (preset === '15m') from = new Date(now.getTime() - 15 * 60 * 1000).toISOString();
    if (preset === '1h') from = new Date(now.getTime() - 60 * 60 * 1000).toISOString();
    if (preset === '6h') from = new Date(now.getTime() - 6 * 60 * 60 * 1000).toISOString();
    if (preset === '7d') from = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
    if (preset === '30d') from = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();

    return { from, to };
};

export function useDrillDown(
    initialScope: DataSemanticProps['scope'] = { type: 'global' },
    initialTimePreset: DataSemanticProps['timeContext']['preset'] = '24h'
) {
    const defaultRange = getRangeFromPreset(initialTimePreset);

    const [state, setState] = useState<{
        currentScope: DataSemanticProps['scope'];
        history: DataSemanticProps['scope'][];
        timeContext: DataSemanticProps['timeContext'];
    }>({
        currentScope: initialScope,
        history: [],
        timeContext: {
            mode: 'REALTIME',
            preset: initialTimePreset,
            range: defaultRange,
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
        }
    });

    const hierarchy: Record<ScopeType, ScopeType | null> = {
        'global': 'site',
        'site': 'building',
        'building': 'floor',
        'floor': 'device',
        'device': 'user',
        'user': null
    };

    const drillDown = useCallback((id: string, type: ScopeType, label?: string) => {
        setState(prev => ({
            ...prev,
            currentScope: { type, id, label },
            history: [...prev.history, prev.currentScope]
        }));
    }, []);

    const goBack = useCallback(() => {
        setState(prev => {
            if (prev.history.length === 0) return prev;
            const newHistory = [...prev.history];
            const previousScope = newHistory.pop()!;
            return {
                ...prev,
                currentScope: previousScope,
                history: newHistory
            };
        });
    }, []);

    const reset = useCallback(() => {
        setState(prev => ({
            ...prev,
            currentScope: initialScope,
            history: []
        }));
    }, [initialScope]);

    const setTimePreset = useCallback((preset: DataSemanticProps['timeContext']['preset']) => {
        if (!preset) return;
        const range = getRangeFromPreset(preset);
        setState(prev => ({
            ...prev,
            timeContext: {
                ...prev.timeContext,
                preset,
                range,
                mode: 'REALTIME'
            }
        }));
    }, []);

    const setTimeRange = useCallback((from: string, to: string) => {
        setState(prev => ({
            ...prev,
            timeContext: {
                ...prev.timeContext,
                preset: undefined,
                range: { from, to },
                mode: 'HISTORICAL'
            }
        }));
    }, []);

    const canDrillDown = (currentType: ScopeType): boolean => {
        return hierarchy[currentType] !== null;
    };

    return {
        scope: state.currentScope,
        breadcrumbs: state.history,
        timeContext: state.timeContext,
        drillDown,
        goBack,
        reset,
        canDrillDown,
        setTimePreset,
        setTimeRange
    };
}
