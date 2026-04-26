/**
 * Mobile Dashboard Layout - CNIAP v2
 * 
 * Responsive dashboard layout optimized for mobile devices
 * with swipe navigation, touch gestures, and mobile-friendly controls
 */

'use client';

import React, { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import type { PanInfo } from 'framer-motion';
import { 
  Menu, 
  X, 
  ChevronLeft, 
  ChevronRight,
  Settings,
  LayoutGrid,
  Filter,
  RefreshCw,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useSwipe, useDoubleTap } from '@/hooks/useTouchGestures';
import { useIsMobile, useViewportSize } from '@/hooks/useResponsive';

interface MobileDashboardLayoutProps {
  children: React.ReactNode;
  sidebar?: React.ReactNode;
  header?: React.ReactNode;
  onRefresh?: () => void;
  className?: string;
}

export function MobileDashboardLayout({
  children,
  sidebar,
  header,
  onRefresh,
  className,
}: MobileDashboardLayoutProps) {
  const isMobile = useIsMobile();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isFiltersOpen, setIsFiltersOpen] = useState(false);
  const { width } = useViewportSize();

  // Swipe handlers for navigation
  const swipeHandlers = useSwipe({
    onSwipeRight: () => {
      if (isMobile && !isSidebarOpen) {
        setIsSidebarOpen(true);
      }
    },
    onSwipeLeft: () => {
      if (isMobile && isSidebarOpen) {
        setIsSidebarOpen(false);
      }
    },
    minSwipeDistance: 50,
  });

  // Double tap to refresh
  const doubleTapHandlers = useDoubleTap({
    onDoubleTap: () => {
      if (onRefresh && isMobile) {
        onRefresh();
      }
    },
  });

  if (!isMobile) {
    // Desktop layout - standard grid
    return (
      <div className={cn('min-h-screen bg-background', className)}>
        {header}
        <div className="flex">
          {sidebar && (
            <aside className="w-64 border-r border-[rgba(255,255,255,0.1)] sticky top-0 h-screen overflow-y-auto">
              {sidebar}
            </aside>
          )}
          <main className="flex-1 p-6">
            {children}
          </main>
        </div>
      </div>
    );
  }

  // Mobile layout with slide-in sidebar and touch gestures
  return (
    <div 
      className={cn('min-h-screen bg-background overflow-hidden', className)}
      {...swipeHandlers}
      {...doubleTapHandlers}
    >
      {/* Mobile Header */}
      <header className="sticky top-0 z-40 flex items-center justify-between px-4 py-3 bg-background/95 backdrop-blur-lg border-b border-[rgba(255,255,255,0.1)]">
        <button
          onClick={() => setIsSidebarOpen(!isSidebarOpen)}
          className="p-2 rounded-lg hover:bg-[rgba(255,255,255,0.1)] transition-colors"
        >
          <Menu className="w-5 h-5" />
        </button>

        {header}

        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsFiltersOpen(!isFiltersOpen)}
            className="p-2 rounded-lg hover:bg-[rgba(255,255,255,0.1)] transition-colors"
          >
            <Filter className="w-5 h-5" />
          </button>
          
          {onRefresh && (
            <button
              onClick={onRefresh}
              className="p-2 rounded-lg hover:bg-[rgba(255,255,255,0.1)] transition-colors"
            >
              <RefreshCw className="w-5 h-5" />
            </button>
          )}
        </div>
      </header>

      {/* Slide-in Sidebar */}
      <AnimatePresence>
        {isSidebarOpen && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsSidebarOpen(false)}
              className="fixed inset-0 bg-[rgba(0,0,0,0.6)] backdrop-blur-sm z-40"
            />

            {/* Sidebar */}
            <motion.aside
              initial={{ x: -width }}
              animate={{ x: 0 }}
              exit={{ x: -width }}
              transition={{ type: 'spring', damping: 30, stiffness: 300 }}
              className="fixed top-0 left-0 bottom-0 w-80 max-w-[85vw] bg-background/98 backdrop-blur-xl border-r border-[rgba(255,255,255,0.1)] z-50 overflow-y-auto"
            >
              <div className="flex items-center justify-between p-4 border-b border-[rgba(255,255,255,0.1)]">
                <h2 className="text-lg font-bold">Menu</h2>
                <button
                  onClick={() => setIsSidebarOpen(false)}
                  className="p-2 rounded-lg hover:bg-[rgba(255,255,255,0.1)] transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-4">
                {sidebar}
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main Content with Pull-to-Refresh Hint */}
      <main className="p-4 pb-20">
        {/* Swipe hint */}
        <div className="flex items-center justify-center gap-2 py-2 text-xs text-muted-foreground">
          <ChevronLeft className="w-3 h-3" />
          <span>Swipe right for menu • Double tap to refresh</span>
          <ChevronRight className="w-3 h-3" />
        </div>

        {children}
      </main>

      {/* Bottom Action Bar */}
      <div className="fixed bottom-0 left-0 right-0 bg-background/95 backdrop-blur-lg border-t border-[rgba(255,255,255,0.1)] z-30">
        <div className="flex items-center justify-around py-3 px-4">
          <button className="flex flex-col items-center gap-1 p-2 rounded-lg hover:bg-[rgba(255,255,255,0.1)] transition-colors">
            <LayoutGrid className="w-5 h-5" />
            <span className="text-xs">Dashboard</span>
          </button>
          
          <button className="flex flex-col items-center gap-1 p-2 rounded-lg hover:bg-[rgba(255,255,255,0.1)] transition-colors">
            <Settings className="w-5 h-5" />
            <span className="text-xs">Settings</span>
          </button>
        </div>
      </div>
    </div>
  );
}

// === MOBILE WIDGET GRID ===

interface MobileWidgetGridProps {
  children: React.ReactNode;
  columns?: 1 | 2;
  gap?: number;
  className?: string;
}

/**
 * Responsive widget grid optimized for mobile
 * Automatically switches between 1 and 2 columns based on viewport
 */
export function MobileWidgetGrid({
  children,
  columns = 1,
  gap = 4,
  className,
}: MobileWidgetGridProps) {
  const isMobile = useIsMobile();

  if (!isMobile) {
    // Desktop: use standard grid
    return (
      <div className={cn('grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6', className)}>
        {children}
      </div>
    );
  }

  // Mobile: optimized single or two-column layout
  return (
    <div
      className={cn(
        'grid',
        columns === 1 ? 'grid-cols-1' : 'grid-cols-2',
        `gap-${gap}`,
        className
      )}
    >
      {children}
    </div>
  );
}

// === SWIPEABLE WIDGET CAROUSEL ===

interface SwipeableWidgetCarouselProps {
  widgets: React.ReactNode[];
  initialIndex?: number;
  onIndexChange?: (index: number) => void;
  className?: string;
}

/**
 * Swipeable carousel for widgets on mobile
 * Allows horizontal swiping between widgets
 */
export function SwipeableWidgetCarousel({
  widgets,
  initialIndex = 0,
  onIndexChange,
  className,
}: SwipeableWidgetCarouselProps) {
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const { width } = useViewportSize();

  const handleDragEnd = useCallback(
    (event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
      const threshold = width * 0.2; // 20% of screen width

      if (info.offset.x > threshold && currentIndex > 0) {
        // Swipe right - previous widget
        const newIndex = currentIndex - 1;
        setCurrentIndex(newIndex);
        onIndexChange?.(newIndex);
      } else if (info.offset.x < -threshold && currentIndex < widgets.length - 1) {
        // Swipe left - next widget
        const newIndex = currentIndex + 1;
        setCurrentIndex(newIndex);
        onIndexChange?.(newIndex);
      }
    },
    [currentIndex, widgets.length, width, onIndexChange]
  );

  return (
    <div className={cn('relative overflow-hidden', className)}>
      <motion.div
        drag="x"
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.2}
        onDragEnd={handleDragEnd}
        animate={{ x: -currentIndex * width }}
        transition={{ type: 'spring', damping: 30, stiffness: 300 }}
        className="flex"
      >
        {widgets.map((widget, index) => (
          <div
            key={index}
            style={{ minWidth: width, maxWidth: width }}
            className="px-4"
          >
            {widget}
          </div>
        ))}
      </motion.div>

      {/* Pagination Dots */}
      <div className="flex items-center justify-center gap-2 mt-4">
        {widgets.map((_, index) => (
          <button
            key={index}
            onClick={() => {
              setCurrentIndex(index);
              onIndexChange?.(index);
            }}
            className={cn(
              'w-2 h-2 rounded-full transition-all duration-300',
              index === currentIndex
                ? 'w-6 bg-primary'
                : 'bg-[rgba(255,255,255,0.3)] hover:bg-[rgba(255,255,255,0.5)]'
            )}
          />
        ))}
      </div>
    </div>
  );
}

// === MOBILE WIDGET CARD ===

interface MobileWidgetCardProps {
  title: string;
  children: React.ReactNode;
  onRefresh?: () => void;
  onSettings?: () => void;
  className?: string;
}

/**
 * Mobile-optimized widget card with touch-friendly controls
 */
export function MobileWidgetCard({
  title,
  children,
  onRefresh,
  onSettings,
  className,
}: MobileWidgetCardProps) {
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefresh = async () => {
    if (!onRefresh) return;
    
    setIsRefreshing(true);
    await onRefresh();
    setTimeout(() => setIsRefreshing(false), 500);
  };

  return (
    <motion.div
      whileTap={{ scale: 0.98 }}
      className={cn(
        'bg-[rgba(255,255,255,0.05)] backdrop-blur-xl rounded-2xl border border-[rgba(255,255,255,0.1)] overflow-hidden',
        className
      )}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-[rgba(255,255,255,0.1)]">
        <h3 className="font-semibold text-sm">{title}</h3>
        <div className="flex items-center gap-2">
          {onRefresh && (
            <button
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="p-1.5 rounded-lg hover:bg-[rgba(255,255,255,0.1)] transition-colors disabled:opacity-[0.5]"
            >
              <RefreshCw className={cn('w-4 h-4', isRefreshing && 'animate-spin')} />
            </button>
          )}
          {onSettings && (
            <button
              onClick={onSettings}
              className="p-1.5 rounded-lg hover:bg-[rgba(255,255,255,0.1)] transition-colors"
            >
              <Settings className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="p-4">
        {children}
      </div>
    </motion.div>
  );
}
