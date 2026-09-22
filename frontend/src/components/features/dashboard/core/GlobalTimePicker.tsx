// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Route icon imports through the application icon registry.
// REASON  : Centralize Tabler icon usage behind the application icon registry.
// IMPACT  : Frontend icon source boundary only; component behavior remains unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17

"use client";

import React from "react";
import { Clock } from "@/lib/icons";
import { DateRangePicker, type DateRange } from "@/components/ui/DateRangePicker";

interface GlobalTimePickerProps {
 // We now pass the full timeContext/range logic
 value: {
 from: string; // ISO
 to: string; // ISO
 };
 onChange: (range: { from: string; to: string }) => void;
}

export function GlobalTimePicker({ value, onChange }: GlobalTimePickerProps) {
 const handleRangeChange = (range: DateRange) => {
 onChange({
 from: range.from.toISOString(),
 to: range.to.toISOString()
 });
 };

 const dateValue = {
 from: new Date(value.from),
 to: new Date(value.to)
 };

 return (
 <div className="flex items-center gap-2">
 <div className="flex items-center text-xs font-medium text-muted-foreground bg-muted/50 px-2 py-1.5 rounded-md">
 <Clock className="w-3.5 h-3.5 mr-1.5" />
 <span className="hidden sm:inline">Time:</span>
 </div>
 <DateRangePicker
 value={dateValue}
 onChange={handleRangeChange}
 />
 </div>
 );
}
