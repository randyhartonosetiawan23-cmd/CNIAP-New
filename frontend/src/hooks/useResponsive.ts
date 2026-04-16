/**
 * Responsive Design Hooks - CNIAP v2
 * 
 * React hooks for responsive behavior and breakpoint detection
 */

import { useState, useEffect, useMemo, useSyncExternalStore } from 'react';

// === BREAKPOINT DEFINITIONS ===

export const BREAKPOINTS = {
  xs: 0,
  sm: 640,
  md: 768,
  lg: 1024,
  xl: 1280,
  '2xl': 1536,
} as const;

export type Breakpoint = keyof typeof BREAKPOINTS;

// === MEDIA QUERY HOOK ===

/**
 * Hook to detect if a media query matches
 * 
 * @example
 * const isMobile = useMediaQuery('(max-width: 768px)');
 * const isDark = useMediaQuery('(prefers-color-scheme: dark)');
 */
export function useMediaQuery(query: string): boolean {
  const subscribe = (onStoreChange: () => void) => {
    if (typeof window === 'undefined') return () => undefined;

    const mediaQuery = window.matchMedia(query);
    const handler = () => onStoreChange();

    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener('change', handler);
      return () => mediaQuery.removeEventListener('change', handler);
    }

    mediaQuery.addListener(handler);
    return () => mediaQuery.removeListener(handler);
  };

  const getSnapshot = () => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia(query).matches;
  };

  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}

// === BREAKPOINT HOOK ===

/**
 * Hook to get current breakpoint
 * 
 * @example
 * const breakpoint = useBreakpoint();
 * if (breakpoint === 'sm') { ... }
 */
export function useBreakpoint(): Breakpoint {
  const [breakpoint, setBreakpoint] = useState<Breakpoint>('md');

  useEffect(() => {
    const updateBreakpoint = () => {
      const width = window.innerWidth;
      
      if (width >= BREAKPOINTS['2xl']) setBreakpoint('2xl');
      else if (width >= BREAKPOINTS.xl) setBreakpoint('xl');
      else if (width >= BREAKPOINTS.lg) setBreakpoint('lg');
      else if (width >= BREAKPOINTS.md) setBreakpoint('md');
      else if (width >= BREAKPOINTS.sm) setBreakpoint('sm');
      else setBreakpoint('xs');
    };

    updateBreakpoint();
    window.addEventListener('resize', updateBreakpoint);
    return () => window.removeEventListener('resize', updateBreakpoint);
  }, []);

  return breakpoint;
}

// === DEVICE TYPE HOOKS ===

/**
 * Hook to detect if device is mobile
 * 
 * @example
 * const isMobile = useIsMobile();
 */
export function useIsMobile(): boolean {
  return useMediaQuery('(max-width: 768px)');
}

/**
 * Hook to detect if device is tablet
 */
export function useIsTablet(): boolean {
  return useMediaQuery('(min-width: 768px) and (max-width: 1024px)');
}

/**
 * Hook to detect if device is desktop
 */
export function useIsDesktop(): boolean {
  return useMediaQuery('(min-width: 1024px)');
}

/**
 * Hook to detect touch device
 */
export function useIsTouchDevice(): boolean {
  const subscribe = () => () => undefined;
  const getSnapshot = () => {
    if (typeof window === 'undefined') return false;
    const legacy = (navigator as Navigator & { msMaxTouchPoints?: number }).msMaxTouchPoints ?? 0;
    return 'ontouchstart' in window || navigator.maxTouchPoints > 0 || legacy > 0;
  };

  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}

// === VIEWPORT SIZE HOOK ===

export interface ViewportSize {
  width: number;
  height: number;
}

/**
 * Hook to get current viewport size
 * 
 * @example
 * const { width, height } = useViewportSize();
 */
export function useViewportSize(): ViewportSize {
  const [size, setSize] = useState<ViewportSize>({
    width: typeof window !== 'undefined' ? window.innerWidth : 0,
    height: typeof window !== 'undefined' ? window.innerHeight : 0,
  });

  useEffect(() => {
    const handleResize = () => {
      setSize({
        width: window.innerWidth,
        height: window.innerHeight,
      });
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return size;
}

// === ORIENTATION HOOK ===

export type Orientation = 'portrait' | 'landscape';

/**
 * Hook to detect device orientation
 * 
 * @example
 * const orientation = useOrientation();
 */
export function useOrientation(): Orientation {
  const [orientation, setOrientation] = useState<Orientation>('portrait');

  useEffect(() => {
    const updateOrientation = () => {
      setOrientation(
        window.innerHeight > window.innerWidth ? 'portrait' : 'landscape'
      );
    };

    updateOrientation();
    window.addEventListener('resize', updateOrientation);
    return () => window.removeEventListener('resize', updateOrientation);
  }, []);

  return orientation;
}

// === COMPOSITE RESPONSIVE HOOK ===

export interface ResponsiveState {
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  isTouch: boolean;
  breakpoint: Breakpoint;
  viewport: ViewportSize;
  orientation: Orientation;
}

/**
 * All-in-one responsive hook
 * 
 * @example
 * const { isMobile, isTablet, isDesktop, breakpoint } = useResponsive();
 */
export function useResponsive(): ResponsiveState {
  const isMobile = useIsMobile();
  const isTablet = useIsTablet();
  const isDesktop = useIsDesktop();
  const isTouch = useIsTouchDevice();
  const breakpoint = useBreakpoint();
  const viewport = useViewportSize();
  const orientation = useOrientation();

  return {
    isMobile,
    isTablet,
    isDesktop,
    isTouch,
    breakpoint,
    viewport,
    orientation,
  };
}

// === RESPONSIVE VALUE HOOK ===

/**
 * Hook to get responsive values based on breakpoint
 * 
 * @example
 * const columns = useResponsiveValue({
 *   xs: 1,
 *   sm: 2,
 *   md: 3,
 *   lg: 4,
 * });
 */
export function useResponsiveValue<T>(values: Partial<Record<Breakpoint, T>>): T | undefined {
  const breakpoint = useBreakpoint();

  return useMemo(() => {
    // Get value for current breakpoint or closest smaller one
    const breakpointOrder: Breakpoint[] = ['xs', 'sm', 'md', 'lg', 'xl', '2xl'];
    const currentIndex = breakpointOrder.indexOf(breakpoint);

    for (let i = currentIndex; i >= 0; i--) {
      const bp = breakpointOrder[i];
      if (values[bp] !== undefined) {
        return values[bp];
      }
    }

    return undefined;
  }, [breakpoint, values]);
}

// === CONTAINER QUERY HOOK ===

/**
 * Hook for element-based responsive behavior (container queries)
 * 
 * @example
 * const containerRef = useRef<HTMLDivElement>(null);
 * const width = useContainerWidth(containerRef);
 */
export function useContainerWidth(ref: React.RefObject<HTMLElement>): number {
  const [width, setWidth] = useState(0);

  useEffect(() => {
    if (!ref.current) return;

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) {
        setWidth(entry.contentRect.width);
      }
    });

    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [ref]);

  return width;
}

// === SAFE AREA HOOK (for notch/rounded corners) ===

export interface SafeArea {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/**
 * Hook to get safe area insets (for devices with notches)
 * 
 * @example
 * const safeArea = useSafeArea();
 * <div style={{ paddingTop: safeArea.top }}>...</div>
 */
export function useSafeArea(): SafeArea {
  const [safeArea, setSafeArea] = useState<SafeArea>({
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  });

  useEffect(() => {
    const computeSafeArea = () => {
      const getEnvValue = (key: string): number => {
        const value = getComputedStyle(document.documentElement)
          .getPropertyValue(`env(safe-area-inset-${key})`)
          .trim();
        return value ? parseInt(value, 10) : 0;
      };

      setSafeArea({
        top: getEnvValue('top'),
        right: getEnvValue('right'),
        bottom: getEnvValue('bottom'),
        left: getEnvValue('left'),
      });
    };

    computeSafeArea();
    window.addEventListener('resize', computeSafeArea);
    return () => window.removeEventListener('resize', computeSafeArea);
  }, []);

  return safeArea;
}

// === PREFER REDUCED MOTION ===

/**
 * Hook to detect if user prefers reduced motion
 * 
 * @example
 * const prefersReducedMotion = usePrefersReducedMotion();
 * const animationDuration = prefersReducedMotion ? 0 : 300;
 */
export function usePrefersReducedMotion(): boolean {
  return useMediaQuery('(prefers-reduced-motion: reduce)');
}
