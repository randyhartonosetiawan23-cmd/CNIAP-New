"use client";

/**
 * Standardized filter row: optional date range slot, active chips, clear-all.
 * Use with `DateRangePicker` passed as `children` or via `extra` slot.
 */

import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { X } from "lucide-react";
import type { ReactNode } from "react";

export interface FilterChip {
    id: string;
    label: string;
    onRemove?: () => void;
}

interface FilterBarProps {
    chips?: FilterChip[];
    onClearAll?: () => void;
    className?: string;
    /** Primary controls (e.g. DateRangePicker + selects) */
    children?: ReactNode;
    /** Secondary slot (export, refresh, etc.) */
    trailing?: ReactNode;
}

export function FilterBar({ chips = [], onClearAll, className, children, trailing }: FilterBarProps) {
    const hasChips = chips.length > 0;

    return (
        <div
            className={cn(
                "flex flex-col gap-3 rounded-xl border border-border/60 bg-card/40 p-3 md:flex-row md:items-center md:justify-between",
                className
            )}
        >
            <div className="flex flex-1 flex-col gap-2 md:flex-row md:items-center md:gap-3">
                {children}
                {hasChips && (
                    <div className="flex flex-wrap items-center gap-2">
                        {chips.map((c) => (
                            <span
                                key={c.id}
                                className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/50 px-2.5 py-1 text-xs font-medium text-foreground"
                            >
                                {c.label}
                                {c.onRemove && (
                                    <button
                                        type="button"
                                        onClick={c.onRemove}
                                        className="rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                                        aria-label={`Remove filter ${c.label}`}
                                    >
                                        <X className="h-3 w-3" />
                                    </button>
                                )}
                            </span>
                        ))}
                        {onClearAll && (
                            <Button type="button" variant="ghost" size="sm" className="h-8 text-xs" onClick={onClearAll}>
                                Clear all
                            </Button>
                        )}
                    </div>
                )}
            </div>
            {trailing && <div className="flex shrink-0 flex-wrap items-center gap-2">{trailing}</div>}
        </div>
    );
}
