"use client";

import type { ReactNode } from "react";
import { useRef } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";

export interface VirtualizedListProps<T> {
    items: T[];
    renderItem: (item: T, index: number) => ReactNode;
    estimateSize?: number;
    overscan?: number;
    className?: string;
    itemClassName?: string;
    getItemKey?: (item: T, index: number) => string | number;
}

/**
 * High-performance virtualized list using TanStack Virtual.
 * 
 * Only renders items visible in the viewport, enabling smooth scrolling
 * for lists with thousands of items.
 * 
 * @example
 * ```tsx
 * <VirtualizedList
 *   items={users}
 *   estimateSize={56}
 *   renderItem={(user) => <UserCard user={user} />}
 * />
 * ```
 */
export function VirtualizedList<T>({
    items,
    renderItem,
    estimateSize = 48,
    overscan = 5,
    className = "",
    itemClassName = "",
    getItemKey,
}: VirtualizedListProps<T>) {
    const parentRef = useRef<HTMLDivElement>(null);

    // eslint-disable-next-line react-hooks/incompatible-library
    const virtualizer = useVirtualizer({
        count: items.length,
        getScrollElement: () => parentRef.current,
        estimateSize: () => estimateSize,
        overscan,
        getItemKey: getItemKey
            ? (index) => getItemKey(items[index], index)
            : undefined,
    });

    const virtualItems = virtualizer.getVirtualItems();

    return (
        <div
            ref={parentRef}
            className={`overflow-auto ${className}`}
            style={{ contain: "strict" }}
        >
            <div
                style={{
                    height: `${virtualizer.getTotalSize()}px`,
                    width: "100%",
                    position: "relative",
                }}
            >
                {virtualItems.map((virtualRow) => {
                    const item = items[virtualRow.index];
                    return (
                        <div
                            key={virtualRow.key}
                            className={itemClassName}
                            style={{
                                position: "absolute",
                                top: 0,
                                left: 0,
                                width: "100%",
                                height: `${virtualRow.size}px`,
                                transform: `translateY(${virtualRow.start}px)`,
                            }}
                        >
                            {renderItem(item, virtualRow.index)}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

/**
 * Virtualized Table Body - for integration with existing tables.
 * 
 * Use this when you need to virtualize table rows specifically.
 */
export interface VirtualizedTableBodyProps<T> {
    items: T[];
    rowHeight: number;
    containerHeight: number;
    renderRow: (item: T, index: number) => ReactNode;
    overscan?: number;
}

export function VirtualizedTableBody<T>({
    items,
    rowHeight,
    containerHeight,
    renderRow,
    overscan = 5,
}: VirtualizedTableBodyProps<T>) {
    const parentRef = useRef<HTMLDivElement>(null);

    // eslint-disable-next-line react-hooks/incompatible-library
    const virtualizer = useVirtualizer({
        count: items.length,
        getScrollElement: () => parentRef.current,
        estimateSize: () => rowHeight,
        overscan,
    });

    const virtualRows = virtualizer.getVirtualItems();

    return (
        <div
            ref={parentRef}
            style={{ height: containerHeight, overflow: "auto" }}
        >
            <div style={{ height: `${virtualizer.getTotalSize()}px`, position: "relative" }}>
                {virtualRows.map((virtualRow) => (
                    <div
                        key={virtualRow.key}
                        style={{
                            position: "absolute",
                            top: 0,
                            left: 0,
                            width: "100%",
                            transform: `translateY(${virtualRow.start}px)`,
                        }}
                    >
                        {renderRow(items[virtualRow.index], virtualRow.index)}
                    </div>
                ))}
            </div>
        </div>
    );
}

/**
 * Hook for creating virtualized scrolling in custom components.
 */
export function useVirtualScroll<T>(
    items: T[],
    options: {
        containerRef: React.RefObject<HTMLElement | null>;
        itemHeight: number;
        overscan?: number;
    }
) {
    // eslint-disable-next-line react-hooks/incompatible-library
    const virtualizer = useVirtualizer({
        count: items.length,
        getScrollElement: () => options.containerRef.current,
        estimateSize: () => options.itemHeight,
        overscan: options.overscan ?? 5,
    });

    return {
        virtualItems: virtualizer.getVirtualItems(),
        totalSize: virtualizer.getTotalSize(),
        scrollToIndex: virtualizer.scrollToIndex,
    };
}
