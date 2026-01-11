import React from 'react';

interface SkeletonProps {
    className?: string;
}

export function Skeleton({ className = '' }: SkeletonProps) {
    return (
        <div
            className={`animate-shimmer rounded bg-surface-highlight ${className}`}
            aria-label="Loading..."
        />
    );
}

export function CardSkeleton() {
    return (
        <div className="p-6 rounded-lg bg-surface border border-border">
            <Skeleton className="h-4 w-1/3 mb-4" />
            <Skeleton className="h-8 w-2/3 mb-2" />
            <Skeleton className="h-3 w-full" />
        </div>
    );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
    return (
        <div className="space-y-3">
            {Array.from({ length: rows }).map((_, i) => (
                <div key={i} className="flex gap-4">
                    <Skeleton className="h-12 flex-1" />
                    <Skeleton className="h-12 w-24" />
                    <Skeleton className="h-12 w-24" />
                </div>
            ))}
        </div>
    );
}

export function WidgetSkeleton() {
    return (
        <div className="p-4 rounded-lg bg-surface/50 backdrop-blur-sm border border-border">
            <div className="flex items-center justify-between mb-4">
                <Skeleton className="h-5 w-32" />
                <Skeleton className="h-8 w-8 rounded-full" />
            </div>
            <Skeleton className="h-24 w-full mb-3" />
            <div className="flex gap-2">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-3 w-16" />
            </div>
        </div>
    );
}

export function StatSkeleton() {
    return (
        <div className="p-4 rounded-lg bg-surface border border-border">
            <Skeleton className="h-3 w-20 mb-2" />
            <Skeleton className="h-8 w-24 mb-1" />
            <Skeleton className="h-3 w-16" />
        </div>
    );
}

export function ChartSkeleton({ height = 'h-64' }: { height?: string }) {
    return (
        <div className={`rounded-lg bg-surface border border-border p-4 ${height}`}>
            <Skeleton className="h-full w-full" />
        </div>
    );
}
