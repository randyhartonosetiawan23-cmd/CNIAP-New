// [2026-05-05] Antigravity
// CHANGE  : Created IndustrialForm shared component
// REASON  : Standardize high-density modal forms with matrix spacing and horizontal dividers
// IMPACT  : All RADIUS provisioning and override forms
// REF     : UI-UX-CONSOLIDATION

import React from "react";
import { cn } from "@/lib/utils";

interface IndustrialFormProps {
    children: React.ReactNode;
    onSubmit: (e: React.FormEvent) => void;
    className?: string;
}

interface IndustrialFormFieldProps {
    label: string;
    children: React.ReactNode;
    className?: string;
    icon?: React.ReactNode;
}

export function IndustrialForm({ children, onSubmit, className }: IndustrialFormProps) {
    return (
        <form onSubmit={onSubmit} className={cn("flex flex-col border border-zinc-800 bg-zinc-950 divide-y divide-zinc-800", className)}>
            {children}
        </form>
    );
}

export function IndustrialFormField({ label, children, className, icon }: IndustrialFormFieldProps) {
    return (
        <div className={cn("p-6 space-y-3", className)}>
            <div className="flex items-center gap-2">
                {icon && <span className="text-zinc-500">{icon}</span>}
                <label className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">
                    {label}
                </label>
            </div>
            <div className="w-full">
                {children}
            </div>
        </div>
    );
}

export function IndustrialFormAction({ children, className }: { children: React.ReactNode; className?: string }) {
    return (
        <div className={cn("p-6", className)}>
            {children}
        </div>
    );
}
