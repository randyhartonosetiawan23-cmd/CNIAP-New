/**
 * Enhanced Widget Skeleton Loading Component - CNIAP v2
 * 
 * Professional loading states with shimmer effects and smooth animations
 */

import React from 'react';
import { cn } from '@/lib/utils';
import { motion } from 'framer-motion';

const shimmerVariants = {
  hidden: { x: '-100%' },
  visible: {
    x: '100%',
    transition: {
      repeat: Infinity,
      duration: 1.5,
      ease: 'easeInOut' as const,
    },
  },
};

function Shimmer() {
  return (
    <motion.div
      className="absolute inset-0 bg-gradient-to-r from-transparent via-[rgba(255,255,255,0.1)] to-transparent"
      initial="hidden"
      animate="visible"
      variants={shimmerVariants}
    />
  );
}

function SkeletonBox({ className }: { className?: string }) {
  return (
    <div className={cn('relative overflow-hidden rounded-lg bg-[rgba(255,255,255,0.05)]', className)}>
      <Shimmer />
    </div>
  );
}

interface WidgetSkeletonProps {
  variant?: 'kpi' | 'chart' | 'list' | 'table' | 'map';
  className?: string;
}

export function WidgetSkeleton({ variant = 'kpi', className }: WidgetSkeletonProps) {

  if (variant === 'kpi') {
    return (
      <div className={cn('space-y-4 p-6', className)}>
        <div className="flex items-center justify-between">
          <SkeletonBox className="h-5 w-32" />
          <SkeletonBox className="h-6 w-6 rounded-full" />
        </div>
        <div className="space-y-3">
          <SkeletonBox className="h-12 w-40" />
          <div className="flex items-center gap-2">
            <SkeletonBox className="h-4 w-16" />
            <SkeletonBox className="h-4 w-24" />
          </div>
        </div>
        <SkeletonBox className="h-16 w-full" />
      </div>
    );
  }

  if (variant === 'chart') {
    const barHeights = ['40%', '55%', '70%', '60%', '85%', '50%', '75%', '65%'];
    return (
      <div className={cn('space-y-4 p-6', className)}>
        <div className="flex items-center justify-between">
          <SkeletonBox className="h-5 w-40" />
          <div className="flex gap-2">
            <SkeletonBox className="h-8 w-20 rounded-full" />
            <SkeletonBox className="h-8 w-20 rounded-full" />
          </div>
        </div>
        <div className="space-y-2">
          <div className="flex items-end justify-between gap-2 h-48">
            {barHeights.map((height, i) => (
              <div key={i} className="flex-1 relative overflow-hidden rounded-lg bg-[rgba(255,255,255,0.05)]" style={{ height }}>
                <Shimmer />
              </div>
            ))}
          </div>
        </div>
        <div className="flex justify-center gap-4">
          <SkeletonBox className="h-3 w-16" />
          <SkeletonBox className="h-3 w-16" />
          <SkeletonBox className="h-3 w-16" />
        </div>
      </div>
    );
  }

  if (variant === 'list') {
    return (
      <div className={cn('space-y-3 p-6', className)}>
        <SkeletonBox className="h-5 w-32 mb-4" />
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex items-center gap-4">
            <SkeletonBox className="h-10 w-10 rounded-full shrink-0" />
            <div className="flex-1 space-y-2">
              <SkeletonBox className="h-4 w-3/4" />
              <SkeletonBox className="h-3 w-1/2" />
            </div>
            <SkeletonBox className="h-6 w-16 rounded-full" />
          </div>
        ))}
      </div>
    );
  }

  if (variant === 'table') {
    return (
      <div className={cn('space-y-3 p-6', className)}>
        <div className="flex gap-4 pb-2 border-b border-[rgba(255,255,255,0.05)]">
          <SkeletonBox className="h-4 w-32" />
          <SkeletonBox className="h-4 w-24" />
          <SkeletonBox className="h-4 w-20" />
          <SkeletonBox className="h-4 flex-1" />
        </div>
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex gap-4">
            <SkeletonBox className="h-8 w-32" />
            <SkeletonBox className="h-8 w-24" />
            <SkeletonBox className="h-8 w-20" />
            <SkeletonBox className="h-8 flex-1" />
          </div>
        ))}
      </div>
    );
  }

  if (variant === 'map') {
    return (
      <div className={cn('relative h-full p-6', className)}>
        <SkeletonBox className="absolute inset-0 rounded-2xl" />
        <div className="relative z-10 space-y-3">
          <SkeletonBox className="h-6 w-48" />
          {Array.from({ length: 4 }).map((_, i) => {
            const top = `${20 + i * 20}%`;
            const left = `${15 + i * 18}%`;
            return (
              <div
                key={i}
                className="h-8 w-8 rounded-full absolute relative overflow-hidden bg-[rgba(255,255,255,0.05)]"
                style={{ top, left }}
              >
                <Shimmer />
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // Default fallback
  return (
    <div className={cn('space-y-4 p-6', className)}>
      <SkeletonBox className="h-6 w-1/3" />
      <SkeletonBox className="h-32 w-full" />
      <SkeletonBox className="h-24 w-full" />
    </div>
  );
}

/**
 * Minimal inline skeleton for small sections
 */
export function InlineSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn('relative overflow-hidden rounded bg-[rgba(255,255,255,0.05)]', className)}>
      <motion.div
        className="absolute inset-0 bg-gradient-to-r from-transparent via-[rgba(255,255,255,0.1)] to-transparent"
        initial={{ x: '-100%' }}
        animate={{ x: '100%' }}
        transition={{
          repeat: Infinity,
          duration: 1.5,
          ease: 'easeInOut',
        }}
      />
    </div>
  );
}

/**
 * Text skeleton for inline text loading
 */
export function TextSkeleton({ lines = 1, className }: { lines?: number; className?: string }) {
  return (
    <div className={cn('space-y-2', className)}>
      {Array.from({ length: lines }).map((_, i) => (
        <InlineSkeleton
          key={i}
          className={cn(
            'h-4',
            i === lines - 1 ? 'w-3/4' : 'w-full'
          )}
        />
      ))}
    </div>
  );
}
