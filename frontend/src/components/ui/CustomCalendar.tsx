"use client";

import React, { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
    format,
    addMonths,
    subMonths,
    startOfMonth,
    endOfMonth,
    startOfWeek,
    endOfWeek,
    eachDayOfInterval,
    isSameMonth,
    isSameDay,
    isToday,
    isWithinInterval
} from "date-fns";
import { cn } from "@/lib/utils";

interface CalendarProps {
    className?: string;
    mode?: "single" | "range";
    selected?: Date | { from: Date; to?: Date };
    onSelect?: (date: Date | undefined) => void;
    onRangeSelect?: (range: { from: Date; to?: Date } | undefined) => void;
}

export function Calendar({ className, mode = "single", selected, onSelect, onRangeSelect }: CalendarProps) {
    const [currentMonth, setCurrentMonth] = useState(new Date());

    const days = React.useMemo(() => {
        const monthStart = startOfMonth(currentMonth);
        const monthEnd = endOfMonth(monthStart);
        const startDate = startOfWeek(monthStart);
        const endDate = endOfWeek(monthEnd);

        return eachDayOfInterval({
            start: startDate,
            end: endDate,
        });
    }, [currentMonth]);

    const handleSelect = (day: Date) => {
        if (mode === "single" && onSelect) {
            onSelect(day);
        } else if (mode === "range" && onRangeSelect) {
            const range = selected as { from: Date; to?: Date } | undefined;
            if (range?.from && !range.to && day >= range.from) {
                onRangeSelect({ from: range.from, to: day });
            } else {
                onRangeSelect({ from: day, to: undefined });
            }
        }
    };

    const isSelected = (day: Date) => {
        if (mode === "single") {
            return selected instanceof Date && isSameDay(day, selected);
        }
        if (mode === "range") {
            const range = selected as { from: Date; to?: Date } | undefined;
            if (!range) return false;
            if (range.from && isSameDay(day, range.from)) return true;
            if (range.to && isSameDay(day, range.to)) return true;
            if (range.from && range.to && isWithinInterval(day, { start: range.from, end: range.to })) return true;
            return false;
        }
        return false;
    };

    const isRangeStart = (day: Date) => {
        const range = selected as { from: Date; to?: Date } | undefined;
        return range?.from && isSameDay(day, range.from);
    };

    const isRangeEnd = (day: Date) => {
        const range = selected as { from: Date; to?: Date } | undefined;
        return range?.to && isSameDay(day, range.to);
    };

    const isRangeMiddle = (day: Date) => {
        const range = selected as { from: Date; to?: Date } | undefined;
        return range?.from && range?.to && isWithinInterval(day, { start: range.from, end: range.to }) && !isSameDay(day, range.from) && !isSameDay(day, range.to);
    };

    const nextMonth = () => setCurrentMonth(addMonths(currentMonth, 1));
    const prevMonth = () => setCurrentMonth(subMonths(currentMonth, 1));

    return (
        <div className={cn("p-3 bg-surface border border-border rounded-lg", className)}>
            <div className="flex items-center justify-between mb-4">
                <button
                    onClick={prevMonth}
                    className="p-1 hover:bg-surface-highlight rounded-md text-foreground-muted hover:text-foreground transition-colors"
                >
                    <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="font-semibold text-sm">
                    {format(currentMonth, "MMMM yyyy")}
                </div>
                <button
                    onClick={nextMonth}
                    className="p-1 hover:bg-surface-highlight rounded-md text-foreground-muted hover:text-foreground transition-colors"
                >
                    <ChevronRight className="w-4 h-4" />
                </button>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-xs mb-2">
                {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map(d => (
                    <div key={d} className="text-foreground-muted font-medium py-1">
                        {d}
                    </div>
                ))}
            </div>

            <div className="grid grid-cols-7 gap-y-1">
                {days.map((day, _idx) => {
                    const isOutside = !isSameMonth(day, currentMonth);
                    const selected = isSelected(day);
                    const start = mode === "range" && isRangeStart(day);
                    const end = mode === "range" && isRangeEnd(day);
                    const middle = mode === "range" && isRangeMiddle(day);

                    return (
                        <button
                            key={day.toISOString()}
                            onClick={() => handleSelect(day)}
                            className={cn(
                                "h-8 w-8 text-sm flex items-center justify-center relative",
                                isOutside && "text-foreground-muted/30",
                                !isOutside && "text-foreground",
                                isToday(day) && !selected && "text-primary font-bold",

                                // Selection Styles
                                (start || end) && "bg-primary text-primary-foreground rounded-md z-10",
                                middle && "bg-[rgba(6,182,212,0.2)] text-primary first:rounded-l-md last:rounded-r-md -mx-[1px] w-[calc(100%+2px)]",

                                // Hover (only if not selected)
                                !selected && !middle && "hover:bg-surface-highlight hover:rounded-md"
                            )}
                        >
                            {format(day, "d")}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
