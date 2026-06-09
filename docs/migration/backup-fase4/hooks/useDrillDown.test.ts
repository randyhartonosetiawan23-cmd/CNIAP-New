/**
 * Tests for useDrillDown hook
 * Covers scope navigation, breadcrumb history, time context, and hierarchy guards
 */

import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useDrillDown } from './useDrillDown';

// ---------------------------------------------------------------------------
// Initial state
// ---------------------------------------------------------------------------
describe('useDrillDown — initial state', () => {
    it('starts at global scope by default', () => {
        const { result } = renderHook(() => useDrillDown());
        expect(result.current.scope.type).toBe('global');
    });

    it('starts with empty breadcrumb history', () => {
        const { result } = renderHook(() => useDrillDown());
        expect(result.current.breadcrumbs).toHaveLength(0);
    });

    it('sets initial time preset to 24h', () => {
        const { result } = renderHook(() => useDrillDown());
        expect(result.current.timeContext.preset).toBe('24h');
    });

    it('starts in REALTIME mode', () => {
        const { result } = renderHook(() => useDrillDown());
        expect(result.current.timeContext.mode).toBe('REALTIME');
    });

    it('initialises timezone to the environment timezone', () => {
        const { result } = renderHook(() => useDrillDown());
        expect(result.current.timeContext.timezone).toBeTruthy();
        // Must be a non-empty string (e.g. 'UTC' or 'Asia/Jakarta')
        expect(typeof result.current.timeContext.timezone).toBe('string');
        expect(result.current.timeContext.timezone.length).toBeGreaterThan(0);
    });

    it('accepts a custom initial scope', () => {
        const { result } = renderHook(() =>
            useDrillDown({ type: 'site', id: 's1', label: 'North Campus' })
        );
        expect(result.current.scope.type).toBe('site');
        expect(result.current.scope.id).toBe('s1');
    });

    it('accepts a custom initial time preset', () => {
        const { result } = renderHook(() => useDrillDown({ type: 'global' }, '7d'));
        expect(result.current.timeContext.preset).toBe('7d');
    });
});

// ---------------------------------------------------------------------------
// drillDown
// ---------------------------------------------------------------------------
describe('useDrillDown — drillDown()', () => {
    it('changes the current scope', () => {
        const { result } = renderHook(() => useDrillDown());

        act(() => {
            result.current.drillDown('site-1', 'site', 'Main Site');
        });

        expect(result.current.scope).toEqual({ type: 'site', id: 'site-1', label: 'Main Site' });
    });

    it('pushes the previous scope onto breadcrumbs', () => {
        const { result } = renderHook(() => useDrillDown());

        act(() => {
            result.current.drillDown('site-1', 'site', 'Main Site');
        });

        expect(result.current.breadcrumbs).toHaveLength(1);
        expect(result.current.breadcrumbs[0].type).toBe('global');
    });

    it('accumulates breadcrumbs across multiple drilldowns', () => {
        const { result } = renderHook(() => useDrillDown());

        act(() => result.current.drillDown('s1', 'site', 'Site'));
        act(() => result.current.drillDown('b1', 'building', 'Bldg A'));
        act(() => result.current.drillDown('f1', 'floor', 'Floor 1'));

        expect(result.current.breadcrumbs).toHaveLength(3);
        expect(result.current.scope.type).toBe('floor');
    });

    it('works without an optional label', () => {
        const { result } = renderHook(() => useDrillDown());

        act(() => {
            result.current.drillDown('dev-42', 'device');
        });

        expect(result.current.scope).toMatchObject({ type: 'device', id: 'dev-42' });
    });
});

// ---------------------------------------------------------------------------
// goBack
// ---------------------------------------------------------------------------
describe('useDrillDown — goBack()', () => {
    it('does nothing when history is empty', () => {
        const { result } = renderHook(() => useDrillDown());

        act(() => {
            result.current.goBack();
        });

        expect(result.current.scope.type).toBe('global');
        expect(result.current.breadcrumbs).toHaveLength(0);
    });

    it('restores the previous scope', () => {
        const { result } = renderHook(() => useDrillDown());

        act(() => result.current.drillDown('s1', 'site', 'Site'));
        act(() => result.current.drillDown('b1', 'building', 'Bldg'));
        act(() => result.current.goBack());

        expect(result.current.scope.type).toBe('site');
        expect(result.current.breadcrumbs).toHaveLength(1);
    });

    it('can navigate back to root after deep drill', () => {
        const { result } = renderHook(() => useDrillDown());

        act(() => result.current.drillDown('s1', 'site'));
        act(() => result.current.drillDown('b1', 'building'));
        act(() => result.current.drillDown('f1', 'floor'));
        act(() => result.current.goBack()); // → building
        act(() => result.current.goBack()); // → site
        act(() => result.current.goBack()); // → global

        expect(result.current.scope.type).toBe('global');
        expect(result.current.breadcrumbs).toHaveLength(0);
    });
});

// ---------------------------------------------------------------------------
// reset
// ---------------------------------------------------------------------------
describe('useDrillDown — reset()', () => {
    it('returns to initial scope', () => {
        const { result } = renderHook(() => useDrillDown());

        act(() => result.current.drillDown('s1', 'site'));
        act(() => result.current.drillDown('b1', 'building'));
        act(() => result.current.reset());

        expect(result.current.scope.type).toBe('global');
    });

    it('clears breadcrumb history', () => {
        const { result } = renderHook(() => useDrillDown());

        act(() => result.current.drillDown('s1', 'site'));
        act(() => result.current.drillDown('b1', 'building'));
        act(() => result.current.reset());

        expect(result.current.breadcrumbs).toHaveLength(0);
    });

    it('respects a custom initial scope on reset', () => {
        const initial = { type: 'site' as const, id: 'main', label: 'Main' };
        const { result } = renderHook(() => useDrillDown(initial));

        act(() => result.current.drillDown('b1', 'building'));
        act(() => result.current.reset());

        expect(result.current.scope).toEqual(initial);
    });
});

// ---------------------------------------------------------------------------
// canDrillDown
// ---------------------------------------------------------------------------
describe('useDrillDown — canDrillDown()', () => {
    it.each([
        ['global', true],
        ['site', true],
        ['building', true],
        ['floor', true],
        ['device', true],
        ['user', false],
    ] as const)('canDrillDown(%s) → %s', (scopeType, expected) => {
        const { result } = renderHook(() => useDrillDown());
        expect(result.current.canDrillDown(scopeType)).toBe(expected);
    });
});

// ---------------------------------------------------------------------------
// setTimePreset
// ---------------------------------------------------------------------------
describe('useDrillDown — setTimePreset()', () => {
    it.each(['5m', '15m', '1h', '6h', '24h', '7d', '30d'] as const)(
        'sets preset %s and switches to REALTIME mode',
        (preset) => {
            const { result } = renderHook(() => useDrillDown());

            act(() => {
                result.current.setTimePreset(preset);
            });

            expect(result.current.timeContext.preset).toBe(preset);
            expect(result.current.timeContext.mode).toBe('REALTIME');
        }
    );

    it('updates the range.from / range.to timestamps', () => {
        const before = Date.now();
        const { result } = renderHook(() => useDrillDown());

        act(() => {
            result.current.setTimePreset('1h');
        });

        const { from, to } = result.current.timeContext.range;
        const fromMs = new Date(from).getTime();
        const toMs = new Date(to).getTime();

        expect(toMs).toBeGreaterThanOrEqual(before);
        // 1h window within a 5s tolerance
        expect(toMs - fromMs).toBeGreaterThanOrEqual(60 * 60 * 1000 - 5000);
        expect(toMs - fromMs).toBeLessThanOrEqual(60 * 60 * 1000 + 5000);
    });

    it('ignores undefined/falsy preset', () => {
        const { result } = renderHook(() => useDrillDown());
        const originalPreset = result.current.timeContext.preset;

        act(() => {
            // setTimePreset guards against falsy - passing undefined tests the guard
            result.current.setTimePreset(undefined as never);
        });

        expect(result.current.timeContext.preset).toBe(originalPreset);
    });
});

// ---------------------------------------------------------------------------
// setTimeRange
// ---------------------------------------------------------------------------
describe('useDrillDown — setTimeRange()', () => {
    it('sets from/to and switches to HISTORICAL mode', () => {
        const { result } = renderHook(() => useDrillDown());
        const from = '2026-03-01T00:00:00.000Z';
        const to = '2026-03-04T00:00:00.000Z';

        act(() => {
            result.current.setTimeRange(from, to);
        });

        expect(result.current.timeContext.range.from).toBe(from);
        expect(result.current.timeContext.range.to).toBe(to);
        expect(result.current.timeContext.mode).toBe('HISTORICAL');
    });

    it('clears the preset when switching to HISTORICAL', () => {
        const { result } = renderHook(() => useDrillDown({ type: 'global' }, '7d'));

        act(() => {
            result.current.setTimeRange('2026-01-01T00:00:00Z', '2026-02-01T00:00:00Z');
        });

        expect(result.current.timeContext.preset).toBeUndefined();
    });
});
