/**
 * Touch Gesture Hooks - CNIAP v2
 * 
 * React hooks for handling touch gestures on mobile devices
 * Supports swipe, pinch-to-zoom, long-press, and double-tap
 */

import { useRef, useEffect, useCallback } from 'react';
import type { TouchEvent } from 'react';

// === SWIPE GESTURES ===

export type SwipeDirection = 'left' | 'right' | 'up' | 'down';

interface SwipeHandlers {
  onSwipeLeft?: () => void;
  onSwipeRight?: () => void;
  onSwipeUp?: () => void;
  onSwipeDown?: () => void;
  onSwipe?: (direction: SwipeDirection) => void;
}

interface UseSwipeOptions extends SwipeHandlers {
  minSwipeDistance?: number;
  maxSwipeTime?: number;
  preventScroll?: boolean;
}

/**
 * Hook for detecting swipe gestures
 * 
 * @example
 * const swipeHandlers = useSwipe({
 *   onSwipeLeft: () => console.log('Swiped left'),
 *   onSwipeRight: () => console.log('Swiped right'),
 *   minSwipeDistance: 50,
 * });
 * 
 * <div {...swipeHandlers}>Swipe me!</div>
 */
export function useSwipe(options: UseSwipeOptions = {}) {
  const {
    onSwipeLeft,
    onSwipeRight,
    onSwipeUp,
    onSwipeDown,
    onSwipe,
    minSwipeDistance = 50,
    maxSwipeTime = 500,
    preventScroll = false,
  } = options;

  const touchStart = useRef<{ x: number; y: number; time: number } | null>(null);

  const handleTouchStart = useCallback((e: TouchEvent) => {
    if (preventScroll) {
      e.preventDefault();
    }
    
    const touch = e.touches[0];
    touchStart.current = {
      x: touch.clientX,
      y: touch.clientY,
      time: Date.now(),
    };
  }, [preventScroll]);

  const handleTouchEnd = useCallback((e: TouchEvent) => {
    if (!touchStart.current) return;

    const touch = e.changedTouches[0];
    const deltaX = touch.clientX - touchStart.current.x;
    const deltaY = touch.clientY - touchStart.current.y;
    const deltaTime = Date.now() - touchStart.current.time;

    touchStart.current = null;

    // Check if swipe is valid
    if (deltaTime > maxSwipeTime) return;

    const absX = Math.abs(deltaX);
    const absY = Math.abs(deltaY);

    // Determine swipe direction
    if (Math.max(absX, absY) < minSwipeDistance) return;

    let direction: SwipeDirection;
    
    if (absX > absY) {
      direction = deltaX > 0 ? 'right' : 'left';
      if (direction === 'left' && onSwipeLeft) onSwipeLeft();
      if (direction === 'right' && onSwipeRight) onSwipeRight();
    } else {
      direction = deltaY > 0 ? 'down' : 'up';
      if (direction === 'up' && onSwipeUp) onSwipeUp();
      if (direction === 'down' && onSwipeDown) onSwipeDown();
    }

    if (onSwipe) onSwipe(direction);
  }, [onSwipeLeft, onSwipeRight, onSwipeUp, onSwipeDown, onSwipe, minSwipeDistance, maxSwipeTime]);

  return {
    onTouchStart: handleTouchStart,
    onTouchEnd: handleTouchEnd,
  };
}

// === PINCH-TO-ZOOM GESTURES ===

interface PinchHandlers {
  onPinchStart?: () => void;
  onPinch?: (scale: number) => void;
  onPinchEnd?: (scale: number) => void;
}

/**
 * Hook for detecting pinch-to-zoom gestures
 * 
 * @example
 * const pinchHandlers = usePinch({
 *   onPinch: (scale) => setZoom(scale),
 *   onPinchEnd: (scale) => console.log('Final scale:', scale),
 * });
 * 
 * <div {...pinchHandlers}>Pinch to zoom</div>
 */
export function usePinch(handlers: PinchHandlers = {}) {
  const { onPinchStart, onPinch, onPinchEnd } = handlers;
  
  const initialDistance = useRef<number | null>(null);
  const isPinching = useRef(false);

  const getDistance = (touch1: React.Touch, touch2: React.Touch): number => {
    const dx = touch1.clientX - touch2.clientX;
    const dy = touch1.clientY - touch2.clientY;
    return Math.sqrt(dx * dx + dy * dy);
  };

  const handleTouchStart = useCallback((e: TouchEvent) => {
    if (e.touches.length === 2) {
      isPinching.current = true;
      initialDistance.current = getDistance(e.touches[0], e.touches[1]);
      onPinchStart?.();
    }
  }, [onPinchStart]);

  const handleTouchMove = useCallback((e: TouchEvent) => {
    if (!isPinching.current || e.touches.length !== 2 || !initialDistance.current) {
      return;
    }

    const currentDistance = getDistance(e.touches[0], e.touches[1]);
    const scale = currentDistance / initialDistance.current;
    
    onPinch?.(scale);
  }, [onPinch]);

  const handleTouchEnd = useCallback((e: TouchEvent) => {
    if (isPinching.current && initialDistance.current) {
      const currentDistance = e.touches.length >= 2 
        ? getDistance(e.touches[0], e.touches[1])
        : initialDistance.current;
      
      const scale = currentDistance / initialDistance.current;
      onPinchEnd?.(scale);
    }

    isPinching.current = false;
    initialDistance.current = null;
  }, [onPinchEnd]);

  return {
    onTouchStart: handleTouchStart,
    onTouchMove: handleTouchMove,
    onTouchEnd: handleTouchEnd,
  };
}

// === LONG PRESS GESTURES ===

interface LongPressHandlers {
  onLongPress?: () => void;
  onLongPressStart?: () => void;
  onLongPressEnd?: () => void;
}

interface UseLongPressOptions extends LongPressHandlers {
  delay?: number;
  moveThreshold?: number;
}

/**
 * Hook for detecting long press gestures
 * 
 * @example
 * const longPressHandlers = useLongPress({
 *   onLongPress: () => console.log('Long pressed!'),
 *   delay: 500,
 * });
 * 
 * <button {...longPressHandlers}>Long press me</button>
 */
export function useLongPress(options: UseLongPressOptions = {}) {
  const {
    onLongPress,
    onLongPressStart,
    onLongPressEnd,
    delay = 500,
    moveThreshold = 10,
  } = options;

  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const startPos = useRef<{ x: number; y: number } | null>(null);
  const isLongPressing = useRef(false);

  const clear = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    startPos.current = null;
  }, []);

  const handleTouchStart = useCallback((e: TouchEvent) => {
    const touch = e.touches[0];
    startPos.current = { x: touch.clientX, y: touch.clientY };
    isLongPressing.current = false;

    timeoutRef.current = setTimeout(() => {
      isLongPressing.current = true;
      onLongPressStart?.();
      onLongPress?.();
    }, delay);
  }, [delay, onLongPress, onLongPressStart]);

  const handleTouchMove = useCallback((e: TouchEvent) => {
    if (!startPos.current) return;

    const touch = e.touches[0];
    const dx = Math.abs(touch.clientX - startPos.current.x);
    const dy = Math.abs(touch.clientY - startPos.current.y);

    // Cancel long press if moved too much
    if (dx > moveThreshold || dy > moveThreshold) {
      clear();
      if (isLongPressing.current) {
        onLongPressEnd?.();
      }
      isLongPressing.current = false;
    }
  }, [clear, moveThreshold, onLongPressEnd]);

  const handleTouchEnd = useCallback(() => {
    clear();
    if (isLongPressing.current) {
      onLongPressEnd?.();
    }
    isLongPressing.current = false;
  }, [clear, onLongPressEnd]);

  useEffect(() => {
    return () => clear();
  }, [clear]);

  return {
    onTouchStart: handleTouchStart,
    onTouchMove: handleTouchMove,
    onTouchEnd: handleTouchEnd,
  };
}

// === DOUBLE TAP GESTURES ===

interface DoubleTapOptions {
  onDoubleTap?: () => void;
  delay?: number;
}

/**
 * Hook for detecting double tap gestures
 * 
 * @example
 * const doubleTapHandlers = useDoubleTap({
 *   onDoubleTap: () => console.log('Double tapped!'),
 * });
 * 
 * <div {...doubleTapHandlers}>Double tap me</div>
 */
export function useDoubleTap(options: DoubleTapOptions = {}) {
  const { onDoubleTap, delay = 300 } = options;
  
  const lastTap = useRef<number>(0);

  const handleTouchEnd = useCallback(() => {
    const now = Date.now();
    const timeSinceLastTap = now - lastTap.current;

    if (timeSinceLastTap < delay && timeSinceLastTap > 0) {
      onDoubleTap?.();
      lastTap.current = 0;
    } else {
      lastTap.current = now;
    }
  }, [delay, onDoubleTap]);

  return {
    onTouchEnd: handleTouchEnd,
  };
}

// === COMBINED GESTURES ===

interface CombinedGestureHandlers extends SwipeHandlers, PinchHandlers, LongPressHandlers {
  onDoubleTap?: () => void;
}

/**
 * Hook that combines multiple gesture handlers
 * Useful when you need multiple gestures on the same element
 * 
 * @example
 * const gestureHandlers = useCombinedGestures({
 *   onSwipeLeft: () => nextPage(),
 *   onSwipeRight: () => prevPage(),
 *   onPinch: (scale) => setZoom(scale),
 *   onLongPress: () => showContextMenu(),
 *   onDoubleTap: () => resetZoom(),
 * });
 * 
 * <div {...gestureHandlers}>Multi-gesture element</div>
 */
export function useCombinedGestures(handlers: CombinedGestureHandlers = {}) {
  const swipeHandlers = useSwipe(handlers);
  const pinchHandlers = usePinch(handlers);
  const longPressHandlers = useLongPress(handlers);
  const doubleTapHandlers = useDoubleTap(handlers);

  const handleTouchStart = useCallback((e: TouchEvent) => {
    swipeHandlers.onTouchStart?.(e);
    pinchHandlers.onTouchStart?.(e);
    longPressHandlers.onTouchStart?.(e);
  }, [swipeHandlers, pinchHandlers, longPressHandlers]);

  const handleTouchMove = useCallback((e: TouchEvent) => {
    pinchHandlers.onTouchMove?.(e);
    longPressHandlers.onTouchMove?.(e);
  }, [pinchHandlers, longPressHandlers]);

  const handleTouchEnd = useCallback((e: TouchEvent) => {
    swipeHandlers.onTouchEnd?.(e);
    pinchHandlers.onTouchEnd?.(e);
    longPressHandlers.onTouchEnd?.();
    doubleTapHandlers.onTouchEnd?.();
  }, [swipeHandlers, pinchHandlers, longPressHandlers, doubleTapHandlers]);

  return {
    onTouchStart: handleTouchStart,
    onTouchMove: handleTouchMove,
    onTouchEnd: handleTouchEnd,
  };
}
