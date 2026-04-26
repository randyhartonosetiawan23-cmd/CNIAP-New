"use client";

import React, { useState } from "react";
import { 
    format, 
    startOfMonth, 
    endOfMonth, 
    startOfWeek, 
    endOfWeek, 
    eachDayOfInterval, 
    isSameMonth, 
    isSameDay, 
    addMonths, 
    subMonths, 
    isWithinInterval,
    parseISO 
} from "date-fns";
import { ChevronLeft, ChevronRight, Shield, Zap } from "lucide-react";
import type { ExamSchedule } from "@/services/academicApi";
import { cn } from "@/lib/utils";

interface CalendarPolicyViewProps {
    exams: ExamSchedule[];
    onSelectExam: (exam: ExamSchedule) => void;
}

/**
 * [AESTHETIC] CalendarPolicyView
 * 
 * Provides a high-fidelity calendar visualization for academic network policies.
 * Enables administrators to see the timeline of automated bandwidth boosts 
 * and restrictive exam modes.
 */
export function CalendarPolicyView({ exams, onSelectExam }: CalendarPolicyViewProps) {
    const [currentMonth, setCurrentMonth] = useState(new Date());

    const days = React.useMemo(() => {
        const monthStart = startOfMonth(currentMonth);
        const monthEnd = endOfMonth(monthStart);
        return eachDayOfInterval({
            start: startOfWeek(monthStart),
            end: endOfWeek(monthEnd),
        });
    }, [currentMonth]);

    const getExamsForDay = (day: Date) => {
        return exams.filter(exam => {
            try {
                const start = parseISO(exam.start_time);
                const end = parseISO(exam.end_time);
                
                // Reset hours for day comparison if it's a multi-day range
                // but for exam schedules they are usually hours.
                // We check if the day is between or on start/end
                return isWithinInterval(day, { 
                    start: startOfWeek(start), // Broaden search for rendering
                    end: endOfWeek(end) 
                }) && (
                    isSameDay(day, start) || 
                    isSameDay(day, end) || 
                    (day > start && day < end)
                );
            } catch {
                return false;
            }
        });
    };

    return (
        <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-2xl animate-fade-in">
            {/* Header */}
            <div className="p-6 border-b border-border flex flex-col md:flex-row items-center justify-between gap-4 bg-primary/[0.03]">
                <div>
                    <h3 className="text-xl font-bold flex items-center gap-2">
                        <Shield className="w-5 h-5 text-primary" />
                        Policy Timeline
                    </h3>
                    <p className="text-sm text-foreground-muted">Visualization of automated academic network policies.</p>
                </div>
                <div className="flex items-center gap-4 bg-surface-highlight/50 p-1.5 rounded-2xl border border-border">
                    <button 
                        onClick={() => setCurrentMonth(subMonths(currentMonth, 1))} 
                        className="p-2 hover:bg-card rounded-xl transition-all hover:shadow-md"
                    >
                        <ChevronLeft className="w-5 h-5" />
                    </button>
                    <span className="font-bold text-lg min-w-[160px] text-center">
                        {format(currentMonth, "MMMM yyyy")}
                    </span>
                    <button 
                        onClick={() => setCurrentMonth(addMonths(currentMonth, 1))} 
                        className="p-2 hover:bg-card rounded-xl transition-all hover:shadow-md"
                    >
                        <ChevronRight className="w-5 h-5" />
                    </button>
                </div>
            </div>

            {/* Weekday Labels */}
            <div className="grid grid-cols-7 border-b border-border bg-surface-highlight/30">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(day => (
                    <div key={day} className="py-4 text-center text-xs font-bold uppercase tracking-widest text-foreground-muted">
                        {day}
                    </div>
                ))}
            </div>

            {/* Calendar Grid */}
            <div className="grid grid-cols-7 auto-rows-[minmax(120px,auto)]">
                {days.map((day) => {
                    const dailyExams = getExamsForDay(day);
                    const isTodayLocal = isSameDay(day, new Date());
                    const isCurrentMonth = isSameMonth(day, currentMonth);

                    return (
                        <div
                            key={day.toISOString()}
                            className={cn(
                                "border-r border-b border-border p-3 transition-colors flex flex-col gap-2 min-h-[120px]",
                                !isCurrentMonth ? "bg-surface-highlight/30 opacity-[0.4]" : "bg-card hover:bg-primary/[0.01]"
                            )}
                        >
                            <div className="flex justify-between items-start">
                                <span className={cn(
                                    "text-sm font-semibold w-8 h-8 flex items-center justify-center rounded-xl transition-all",
                                    isTodayLocal && "bg-primary text-primary-foreground shadow-lg shadow-[rgba(6,182,212,0.3)] scale-110",
                                    !isTodayLocal && isCurrentMonth && "text-foreground",
                                    !isTodayLocal && !isCurrentMonth && "text-foreground-muted"
                                )}>
                                    {format(day, "d")}
                                </span>
                                {dailyExams.length > 0 && isCurrentMonth && (
                                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-[rgba(6,182,212,0.1)] text-primary">
                                        {dailyExams.length}
                                    </span>
                                )}
                            </div>

                            <div className="flex flex-col gap-1.5 mt-1">
                                {dailyExams.map(exam => (
                                    <button
                                        key={exam.id}
                                        onClick={() => onSelectExam(exam)}
                                        className={cn(
                                            "text-[10px] sm:text-xs px-2.5 py-1.5 rounded-xl text-left truncate flex items-center gap-2 transition-all group",
                                            exam.is_active 
                                                ? "bg-gradient-to-r from-[rgba(6,182,212,0.2)] to-[rgba(6,182,212,0.1)] border border-[rgba(6,182,212,0.3)] text-primary font-bold shadow-sm"
                                                : "bg-surface-highlight/50 border border-border text-foreground-base hover:border-[rgba(6,182,212,0.3)]"
                                        )}
                                    >
                                        <div className={cn(
                                            "w-1.5 h-1.5 rounded-full",
                                            exam.is_active ? "bg-primary animate-pulse" : "bg-foreground-muted/30"
                                        )} />
                                        <span className="truncate">{exam.name}</span>
                                        {exam.is_active && <Zap className="w-3 h-3 ml-auto animate-bounce-slow" />}
                                    </button>
                                ))}
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Legend */}
            <div className="p-4 bg-surface-highlight/20 border-t border-border flex flex-wrap gap-6 justify-center">
                <div className="flex items-center gap-2 text-xs font-medium text-foreground-muted">
                    <div className="w-3 h-3 rounded-full bg-primary" />
                    <span>Active Policy</span>
                </div>
                <div className="flex items-center gap-2 text-xs font-medium text-foreground-muted">
                    <div className="w-3 h-3 rounded-full bg-surface-highlight border border-border" />
                    <span>Scheduled Policy</span>
                </div>
                <div className="flex items-center gap-2 text-xs font-medium text-foreground-muted">
                    <Zap className="w-3 h-3 text-primary" />
                    <span>Real-time Enforcement</span>
                </div>
            </div>
        </div>
    );
}
