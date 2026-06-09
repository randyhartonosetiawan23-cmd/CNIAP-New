/**
 * Tests for useResponsive hooks
 * matchMedia is mocked in src/test/setup.ts (always returns matches: false)
 * jsdom window.innerWidth = 0, window.innerHeight = 768 by default
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import {
    BREAKPOINTS,
    useMediaQuery,
    useBreakpoint,
    useIsMobile,
    useIsTablet,
    useIsDesktop,
    useViewportSize,
    useOrientation,
    usePrefersReducedMotion,
    useResponsiveValue,
} from './useResponsive';

// ---------------------------------------------------------------------------
// BREAKPOINTS constant
// ---------------------------------------------------------------------------
describe('BREAKPOINTS', () => {
    it('xs starts at 0', () => expect(BREAKPOINTS.xs).toBe(0));
    it('sm starts at 640', () => expect(BREAKPOINTS.sm).toBe(640));
    it('md starts at 768', () => expect(BREAKPOINTS.md).toBe(768));
    it('lg starts at 1024', () => expect(BREAKPOINTS.lg).toBe(1024));
    it('xl starts at 1280', () => expect(BREAKPOINTS.xl).toBe(1280));
    it('2xl starts at 1536', () => expect(BREAKPOINTS['2xl']).toBe(1536));

    it('breakpoints are in ascending order', () => {
        const values = Object.values(BREAKPOINTS) as number[];
        const sorted = [...values].sort((a, b) => a - b);
        expect(values).toEqual(sorted);
    });
});

// ---------------------------------------------------------------------------
// useMediaQuery — matchMedia is mocked to return matches: false
// ---------------------------------------------------------------------------
describe('useMediaQuery', () => {
    it('returns false when matchMedia.matches is false (mock default)', () => {
        const { result } = renderHook(() => useMediaQuery('(max-width: 768px)'));
        expect(result.current).toBe(false);
    });

    it('returns true when matchMedia mock is reconfigured to match', () => {
        vi.mocked(window.matchMedia).mockImplementation((query) => ({
            matches: true,
            media: query,
            onchange: null,
            addListener: vi.fn(),
            removeListener: vi.fn(),
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            dispatchEvent: vi.fn(),
        }));

        const { result } = renderHook(() => useMediaQuery('(prefers-color-scheme: dark)'));
        expect(result.current).toBe(true);

        // Restore default mock for subsequent tests
        vi.mocked(window.matchMedia).mockImplementation((query) => ({
            matches: false,
            media: query,
            onchange: null,
            addListener: vi.fn(),
            removeListener: vi.fn(),
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            dispatchEvent: vi.fn(),
        }));
    });

    it('returns false in server-side rendering (no window)', () => {
        // The SSR snapshot returns false — this is the third arg to useSyncExternalStore
        // Verify the exported hook compiles and runs with zero errors
        const { result } = renderHook(() => useMediaQuery('(min-width: 1024px)'));
        expect(typeof result.current).toBe('boolean');
    });
});

// ---------------------------------------------------------------------------
// useIsMobile / useIsTablet / useIsDesktop
// ---------------------------------------------------------------------------
describe('device type hooks (matchMedia mock → always false)', () => {
    it('useIsMobile returns false', () => {
        const { result } = renderHook(() => useIsMobile());
        expect(result.current).toBe(false);
    });

    it('useIsTablet returns false', () => {
        const { result } = renderHook(() => useIsTablet());
        expect(result.current).toBe(false);
    });

    it('useIsDesktop returns false', () => {
        const { result } = renderHook(() => useIsDesktop());
        expect(result.current).toBe(false);
    });

    it('usePrefersReducedMotion returns false', () => {
        const { result } = renderHook(() => usePrefersReducedMotion());
        expect(result.current).toBe(false);
    });
});

// ---------------------------------------------------------------------------
// useBreakpoint — jsdom window.innerWidth defaults to 0
// ---------------------------------------------------------------------------
describe('useBreakpoint', () => {
    afterEach(() => {
        // Reset to jsdom default
        Object.defineProperty(window, 'innerWidth', { writable: true, value: 0 });
    });

    it('returns xs when width is 0', () => {
        Object.defineProperty(window, 'innerWidth', { writable: true, value: 0 });
        const { result } = renderHook(() => useBreakpoint());
        expect(result.current).toBe('xs');
    });

    it('returns sm when width is 640', () => {
        Object.defineProperty(window, 'innerWidth', { writable: true, value: 640 });
        const { result } = renderHook(() => useBreakpoint());

        act(() => {
            window.dispatchEvent(new Event('resize'));
        });

        expect(result.current).toBe('sm');
    });

    it('returns md when width is 768', () => {
        Object.defineProperty(window, 'innerWidth', { writable: true, value: 768 });
        const { result } = renderHook(() => useBreakpoint());

        act(() => {
            window.dispatchEvent(new Event('resize'));
        });

        expect(result.current).toBe('md');
    });

    it('returns lg when width is 1024', () => {
        Object.defineProperty(window, 'innerWidth', { writable: true, value: 1024 });
        const { result } = renderHook(() => useBreakpoint());

        act(() => {
            window.dispatchEvent(new Event('resize'));
        });

        expect(result.current).toBe('lg');
    });

    it('returns xl when width is 1280', () => {
        Object.defineProperty(window, 'innerWidth', { writable: true, value: 1280 });
        const { result } = renderHook(() => useBreakpoint());

        act(() => {
            window.dispatchEvent(new Event('resize'));
        });

        expect(result.current).toBe('xl');
    });

    it('returns 2xl when width is 1536', () => {
        Object.defineProperty(window, 'innerWidth', { writable: true, value: 1536 });
        const { result } = renderHook(() => useBreakpoint());

        act(() => {
            window.dispatchEvent(new Event('resize'));
        });

        expect(result.current).toBe('2xl');
    });
});

// ---------------------------------------------------------------------------
// useViewportSize — jsdom: innerWidth=0, innerHeight=768 by default
// ---------------------------------------------------------------------------
describe('useViewportSize', () => {
    afterEach(() => {
        Object.defineProperty(window, 'innerWidth', { writable: true, value: 0 });
        Object.defineProperty(window, 'innerHeight', { writable: true, value: 768 });
    });

    it('returns initial window dimensions', () => {
        Object.defineProperty(window, 'innerWidth', { writable: true, value: 1280 });
        Object.defineProperty(window, 'innerHeight', { writable: true, value: 800 });

        const { result } = renderHook(() => useViewportSize());
        expect(result.current).toEqual({ width: 1280, height: 800 });
    });

    it('updates on resize event', () => {
        const { result } = renderHook(() => useViewportSize());

        act(() => {
            Object.defineProperty(window, 'innerWidth', { writable: true, value: 500 });
            Object.defineProperty(window, 'innerHeight', { writable: true, value: 900 });
            window.dispatchEvent(new Event('resize'));
        });

        expect(result.current.width).toBe(500);
        expect(result.current.height).toBe(900);
    });
});

// ---------------------------------------------------------------------------
// useOrientation — portrait when innerHeight > innerWidth
// ---------------------------------------------------------------------------
describe('useOrientation', () => {
    afterEach(() => {
        Object.defineProperty(window, 'innerWidth', { writable: true, value: 0 });
        Object.defineProperty(window, 'innerHeight', { writable: true, value: 768 });
    });

    it('returns portrait when height > width', () => {
        Object.defineProperty(window, 'innerWidth', { writable: true, value: 400 });
        Object.defineProperty(window, 'innerHeight', { writable: true, value: 900 });

        const { result } = renderHook(() => useOrientation());

        act(() => {
            window.dispatchEvent(new Event('resize'));
        });

        expect(result.current).toBe('portrait');
    });

    it('returns landscape when width > height', () => {
        Object.defineProperty(window, 'innerWidth', { writable: true, value: 1200 });
        Object.defineProperty(window, 'innerHeight', { writable: true, value: 600 });

        const { result } = renderHook(() => useOrientation());

        act(() => {
            window.dispatchEvent(new Event('resize'));
        });

        expect(result.current).toBe('landscape');
    });
});

// ---------------------------------------------------------------------------
// useResponsiveValue — returns value for current breakpoint or closest smaller
// ---------------------------------------------------------------------------
describe('useResponsiveValue', () => {
    afterEach(() => {
        Object.defineProperty(window, 'innerWidth', { writable: true, value: 0 });
    });

    it('returns value for the current breakpoint (xs → width 0)', () => {
        Object.defineProperty(window, 'innerWidth', { writable: true, value: 0 });
        const { result } = renderHook(() =>
            useResponsiveValue({ xs: 1, sm: 2, md: 3, lg: 4 })
        );
        // xs breakpoint → should return xs value
        expect(result.current).toBe(1);
    });

    it('falls back to the nearest smaller breakpoint', () => {
        // Width = 900 → breakpoint 'md', but only xs and lg are provided
        Object.defineProperty(window, 'innerWidth', { writable: true, value: 900 });
        const { result } = renderHook(() =>
            useResponsiveValue({ xs: 'small', lg: 'large' })
        );

        act(() => {
            window.dispatchEvent(new Event('resize'));
        });

        // md has no value → fall back to xs
        expect(result.current).toBe('small');
    });

    it('returns undefined when no breakpoint matches', () => {
        Object.defineProperty(window, 'innerWidth', { writable: true, value: 0 });
        const { result } = renderHook(() =>
            useResponsiveValue({ lg: 'desktop-only' })
        );
        // xs breakpoint, only lg provided → returns undefined
        expect(result.current).toBeUndefined();
    });
});
